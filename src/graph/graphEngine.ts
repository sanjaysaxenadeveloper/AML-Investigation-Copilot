import { MultiDirectedGraph } from 'graphology';
import { Account, Customer, GraphPathRecord, Transaction } from '../data/schema';
import { InMemoryRelationalStore } from '../data/store';

export interface EgoNode {
  account_id: string;
  customer_id: string;
  customer_name: string;
  segment: string;
  kyc_risk: string;
  country: string;
  dormant_flag: boolean;
  hop_distance: number;
  total_inflow: number;
  total_outflow: number;
  pass_through_ratio: number;
  suspicious_flag: boolean;
  community_id: string;
}

export interface EgoNetworkResult {
  focal_account_id: string;
  hops: number;
  nodes: EgoNode[];
  edges: Transaction[];
}

export interface FanInFanOutResult {
  account_id: string;
  unique_in_degree: number;
  unique_out_degree: number;
  burst_72h_in_degree: number;
  burst_72h_out_degree: number;
  inbound_txn_ids: string[];
  outbound_txn_ids: string[];
  is_fan_out_hub: boolean;
  is_fan_in_hub: boolean;
  scatter_gather_paths: GraphPathRecord[];
  layering_paths: GraphPathRecord[];
  hub_paths: GraphPathRecord[];
}

export interface CentralityResult {
  account_id: string;
  in_degree: number;
  out_degree: number;
  degree_centrality: number;
  betweenness_centrality: number;
}

export interface CommunityResult {
  account_id: string;
  community_id: string;
  community_size: number;
  member_account_ids: string[];
}

export class TransactionGraphEngine {
  private readonly store: InMemoryRelationalStore;
  private readonly graph: MultiDirectedGraph;
  private readonly communityByAccount = new Map<string, string>();
  private readonly membersByCommunity = new Map<string, string[]>();
  private readonly pathRegistry = new Map<string, GraphPathRecord>();

  constructor(store: InMemoryRelationalStore) {
    this.store = store;
    this.graph = new MultiDirectedGraph();
    this.buildGraph();
    this.computeCommunities();
  }

  private buildGraph(): void {
    for (const acct of this.store.getAccounts()) {
      const cust = this.store.getCustomer(acct.customer_id);
      this.graph.addNode(acct.account_id, {
        account: acct,
        customer: cust,
      });
    }

    for (const txn of this.store.getTransactions()) {
      if (!this.graph.hasNode(txn.from_acct)) {
        this.graph.addNode(txn.from_acct);
      }
      if (!this.graph.hasNode(txn.to_acct)) {
        this.graph.addNode(txn.to_acct);
      }
      this.graph.addDirectedEdgeWithKey(txn.txn_id, txn.from_acct, txn.to_acct, {
        txn,
      });
    }
  }

  /**
   * Deterministic weighted Label Propagation (Louvain-style modularity clusters)
   * over the transaction graph so every account receives a stable community_id.
   */
  private computeCommunities(): void {
    const nodes = this.graph.nodes().sort();
    const labels = new Map<string, string>();
    nodes.forEach((n, idx) => labels.set(n, `COMM-${String(idx + 1).padStart(3, '0')}`));

    // Precompute undirected neighbor weights (sum of log(1 + amount))
    const neighborWeights = new Map<string, Map<string, number>>();
    for (const n of nodes) {
      neighborWeights.set(n, new Map());
    }
    this.graph.forEachEdge((_edge, attrs, source, target) => {
      if (source === target) return;
      const txn = attrs.txn as Transaction | undefined;
      const w = Math.log1p(txn?.amount ?? 100);
      const sMap = neighborWeights.get(source)!;
      sMap.set(target, (sMap.get(target) ?? 0) + w);
      const tMap = neighborWeights.get(target)!;
      tMap.set(source, (tMap.get(source) ?? 0) + w);
    });

    for (let iter = 0; iter < 12; iter++) {
      let changed = false;
      for (const n of nodes) {
        const nWeights = neighborWeights.get(n)!;
        if (nWeights.size === 0) continue;
        const scoreByLabel = new Map<string, number>();
        for (const [nbr, w] of nWeights.entries()) {
          const lbl = labels.get(nbr)!;
          scoreByLabel.set(lbl, (scoreByLabel.get(lbl) ?? 0) + w);
        }
        let bestLbl = labels.get(n)!;
        let bestScore = -1;
        for (const [lbl, sc] of Array.from(scoreByLabel.entries()).sort((a, b) =>
          a[0].localeCompare(b[0])
        )) {
          if (sc > bestScore) {
            bestScore = sc;
            bestLbl = lbl;
          }
        }
        if (bestLbl !== labels.get(n)) {
          labels.set(n, bestLbl);
          changed = true;
        }
      }
      if (!changed) break;
    }

    // Re-index communities cleanly COMM-001..COMM-K
    const canonical = new Map<string, string>();
    let seq = 1;
    this.communityByAccount.clear();
    this.membersByCommunity.clear();

    for (const n of nodes) {
      const raw = labels.get(n)!;
      if (!canonical.has(raw)) {
        canonical.set(raw, `COMM-${String(seq++).padStart(3, '0')}`);
      }
      const cid = canonical.get(raw)!;
      this.communityByAccount.set(n, cid);
      const list = this.membersByCommunity.get(cid) ?? [];
      list.push(n);
      this.membersByCommunity.set(cid, list);
    }
  }

  private registerPath(path: GraphPathRecord): GraphPathRecord {
    this.pathRegistry.set(path.path_id, path);
    return path;
  }

  hasPathId(pathId: string): boolean {
    return this.pathRegistry.has(pathId);
  }

  getPath(pathId: string): GraphPathRecord | undefined {
    return this.pathRegistry.get(pathId);
  }

  getAllRegisteredPaths(): GraphPathRecord[] {
    return Array.from(this.pathRegistry.values());
  }

  // ============================================================================
  // Deterministic Graph Tools (§6 — Plain TypeScript, never LLM)
  // ============================================================================

  egoNetwork(accountId: string, hops = 2): EgoNetworkResult {
    if (!this.graph.hasNode(accountId)) {
      return { focal_account_id: accountId, hops, nodes: [], edges: [] };
    }

    const distances = new Map<string, number>([[accountId, 0]]);
    const queue: string[] = [accountId];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const d = distances.get(curr)!;
      if (d >= hops) continue;

      const neighbors = new Set<string>([
        ...this.graph.inNeighbors(curr),
        ...this.graph.outNeighbors(curr),
      ]);
      for (const nbr of neighbors) {
        if (!distances.has(nbr)) {
          distances.set(nbr, d + 1);
          queue.push(nbr);
        }
      }
    }

    const nodes: EgoNode[] = [];
    for (const [nid, dist] of distances.entries()) {
      const acct = this.store.getAccount(nid);
      const cust: Customer | undefined = acct
        ? this.store.getCustomer(acct.customer_id)
        : undefined;
      const pt = this.store.passThroughRatio(nid);
      const st = this.store.structuringScore(nid);
      const suspiciousFlag =
        pt.is_rapid_conduit ||
        st.sub_threshold_cash_count >= 3 ||
        Boolean(acct?.dormant_flag && pt.total_inflow > 25000);

      nodes.push({
        account_id: nid,
        customer_id: acct?.customer_id ?? 'UNKNOWN',
        customer_name: cust?.name ?? nid,
        segment: cust?.segment ?? 'retail',
        kyc_risk: cust?.kyc_risk ?? 'low',
        country: acct?.country ?? 'US',
        dormant_flag: acct?.dormant_flag ?? false,
        hop_distance: dist,
        total_inflow: pt.total_inflow,
        total_outflow: pt.total_outflow,
        pass_through_ratio: pt.pass_through_ratio,
        suspicious_flag: suspiciousFlag,
        community_id: this.communityByAccount.get(nid) ?? 'COMM-000',
      });
    }

    const edges: Transaction[] = [];
    const seenTxns = new Set<string>();
    for (const nid of distances.keys()) {
      this.graph.forEachOutEdge(nid, (_edgeKey, attrs, _src, dst) => {
        if (distances.has(dst)) {
          const txn = attrs.txn as Transaction;
          if (txn && !seenTxns.has(txn.txn_id)) {
            seenTxns.add(txn.txn_id);
            edges.push(txn);
          }
        }
      });
    }
    edges.sort((a, b) => a.epoch_ms - b.epoch_ms);

    return {
      focal_account_id: accountId,
      hops,
      nodes,
      edges,
    };
  }

  findCycles(accountId: string, maxLength = 5): GraphPathRecord[] {
    const ego = this.egoNetwork(accountId, 3);
    const allowedNodes = new Set(ego.nodes.map((n) => n.account_id));
    if (!allowedNodes.has(accountId)) return [];

    // Group directed edges between (u -> v) sorted chronologically
    const outEdgesByNode = new Map<string, Transaction[]>();
    for (const e of ego.edges) {
      const list = outEdgesByNode.get(e.from_acct) ?? [];
      list.push(e);
      outEdgesByNode.set(e.from_acct, list);
    }

    const foundCycles: GraphPathRecord[] = [];
    const seenCycleSignatures = new Set<string>();

    const dfs = (
      current: string,
      visitedNodes: string[],
      usedTxns: Transaction[],
      lastEpoch: number
    ) => {
      if (usedTxns.length >= maxLength) return;
      const outTxns = outEdgesByNode.get(current) ?? [];
      for (const t of outTxns) {
        if (lastEpoch > 0 && t.epoch_ms < lastEpoch - 3600 * 1000) {
          continue; // Keep cycles chronologically plausible
        }
        if (t.to_acct === accountId && visitedNodes.length >= 3) {
          const allTxns = [...usedTxns, t];
          const sig = [...allTxns.map((x) => x.txn_id)].sort().join('|');
          if (!seenCycleSignatures.has(sig)) {
            seenCycleSignatures.add(sig);
            const pathId = `PATH-CYC-${accountId.replace('ACCT-', '')}-${foundCycles.length + 1}`;
            const totalAmt =
              Math.round(allTxns.reduce((s, x) => s + x.amount, 0) * 100) / 100;
            foundCycles.push(
              this.registerPath({
                path_id: pathId,
                description: `Directed ${visitedNodes.length}-hop cycle: ${[...visitedNodes, accountId].join(' -> ')}`,
                account_ids: [...visitedNodes, accountId],
                txn_ids: allTxns.map((x) => x.txn_id),
                total_amount: totalAmt,
                pattern_type: 'cycle',
              })
            );
          }
        } else if (
          allowedNodes.has(t.to_acct) &&
          !visitedNodes.includes(t.to_acct) &&
          visitedNodes.length < maxLength
        ) {
          dfs(t.to_acct, [...visitedNodes, t.to_acct], [...usedTxns, t], t.epoch_ms);
        }
      }
    };

    dfs(accountId, [accountId], [], 0);
    return foundCycles;
  }

  fanInFanOut(accountId: string): FanInFanOutResult {
    const inTxns = this.store.getAccountTransactions(accountId, { direction: 'in' });
    const outTxns = this.store.getAccountTransactions(accountId, { direction: 'out' });

    const uniqueIn = new Set(inTxns.map((t) => t.from_acct));
    const uniqueOut = new Set(outTxns.map((t) => t.to_acct));

    // Peak 72h unique counterparty degree
    const win72Ms = 72 * 3600 * 1000;
    const maxUniqueInWindow = (txns: Transaction[], peerFn: (t: Transaction) => string) => {
      let best = 0;
      let bestTxns: Transaction[] = [];
      for (let i = 0; i < txns.length; i++) {
        const peers = new Set<string>();
        const slice: Transaction[] = [];
        for (let j = i; j < txns.length && txns[j].epoch_ms - txns[i].epoch_ms <= win72Ms; j++) {
          peers.add(peerFn(txns[j]));
          slice.push(txns[j]);
        }
        if (peers.size > best) {
          best = peers.size;
          bestTxns = slice;
        }
      }
      return { degree: best, txns: bestTxns };
    };

    const burstIn = maxUniqueInWindow(inTxns, (t) => t.from_acct);
    const burstOut = maxUniqueInWindow(outTxns, (t) => t.to_acct);

    const hubPaths: GraphPathRecord[] = [];
    const isFanOut = burstOut.degree >= 4;
    const isFanIn = burstIn.degree >= 4;

    if (isFanOut) {
      const pid = `PATH-FOUT-${accountId.replace('ACCT-', '')}`;
      const peers = Array.from(new Set(burstOut.txns.map((t) => t.to_acct)));
      hubPaths.push(
        this.registerPath({
          path_id: pid,
          description: `72h Fan-Out burst from ${accountId} to ${peers.length} counterparties`,
          account_ids: [accountId, ...peers],
          txn_ids: burstOut.txns.map((t) => t.txn_id),
          total_amount: Math.round(burstOut.txns.reduce((s, t) => s + t.amount, 0) * 100) / 100,
          pattern_type: 'fan_out',
        })
      );
    }

    if (isFanIn) {
      const pid = `PATH-FIN-${accountId.replace('ACCT-', '')}`;
      const peers = Array.from(new Set(burstIn.txns.map((t) => t.from_acct)));
      hubPaths.push(
        this.registerPath({
          path_id: pid,
          description: `72h Fan-In aggregation into ${accountId} from ${peers.length} counterparties`,
          account_ids: [...peers, accountId],
          txn_ids: burstIn.txns.map((t) => t.txn_id),
          total_amount: Math.round(burstIn.txns.reduce((s, t) => s + t.amount, 0) * 100) / 100,
          pattern_type: 'fan_in',
        })
      );
    }

    // Detect Scatter-Gather (accountId -> intermediate k -> common sink S across >=3 distinct intermediaries)
    const scatterGatherPaths: GraphPathRecord[] = [];
    const sinkToRelayBranches = new Map<
      string,
      Array<{ relay: string; leg1: Transaction; leg2: Transaction }>
    >();

    for (const leg1 of outTxns) {
      const relay = leg1.to_acct;
      if (relay === accountId) continue;
      const relayOut = this.store.getAccountTransactions(relay, { direction: 'out' });
      for (const leg2 of relayOut) {
        if (
          leg2.to_acct !== accountId &&
          leg2.epoch_ms >= leg1.epoch_ms &&
          leg2.epoch_ms - leg1.epoch_ms <= 72 * 3600 * 1000 &&
          leg2.amount >= leg1.amount * 0.8 &&
          leg2.amount <= leg1.amount * 1.05
        ) {
          const branches = sinkToRelayBranches.get(leg2.to_acct) ?? [];
          if (!branches.some((b) => b.relay === relay)) {
            branches.push({ relay, leg1, leg2 });
            sinkToRelayBranches.set(leg2.to_acct, branches);
          }
        }
      }
    }

    let sgIdx = 1;
    for (const [sink, branches] of sinkToRelayBranches.entries()) {
      if (branches.length >= 3) {
        const txns = branches.flatMap((b) => [b.leg1, b.leg2]);
        const relays = branches.map((b) => b.relay);
        const pid = `PATH-SG-${accountId.replace('ACCT-', '')}-${sgIdx++}`;
        scatterGatherPaths.push(
          this.registerPath({
            path_id: pid,
            description: `Scatter-Gather relay from ${accountId} via [${relays.join(', ')}] reconverging at ${sink}`,
            account_ids: [accountId, ...relays, sink],
            txn_ids: txns.map((t) => t.txn_id),
            total_amount: Math.round(
              branches.reduce((s, b) => s + b.leg1.amount, 0) * 100
            ) / 100,
            pattern_type: 'scatter_gather',
          })
        );
      }
    }

    // Detect Multi-Hop Rapid Pass-Through Layering Chains passing through accountId
    const layeringPaths: GraphPathRecord[] = [];
    const ego = this.egoNetwork(accountId, 3);
    const outMap = new Map<string, Transaction[]>();
    for (const e of ego.edges) {
      const l = outMap.get(e.from_acct) ?? [];
      l.push(e);
      outMap.set(e.from_acct, l);
    }

    // Look for 3+ edge chains where consecutive transfers preserve 82%-105% within 24h per hop and cross accountId
    const candidateStarts = ego.nodes.map((n) => n.account_id);
    const seenChainSigs = new Set<string>();

    const buildChains = (curr: string, nodesAcc: string[], txnsAcc: Transaction[]) => {
      if (txnsAcc.length >= 3 && nodesAcc.includes(accountId)) {
        const sig = txnsAcc.map((t) => t.txn_id).join('>');
        if (!seenChainSigs.has(sig)) {
          seenChainSigs.add(sig);
          const pid = `PATH-LAY-${accountId.replace('ACCT-', '')}-${layeringPaths.length + 1}`;
          layeringPaths.push(
            this.registerPath({
              path_id: pid,
              description: `${txnsAcc.length}-hop rapid layering chain: ${nodesAcc.join(' -> ')}`,
              account_ids: nodesAcc,
              txn_ids: txnsAcc.map((t) => t.txn_id),
              total_amount: txnsAcc[0].amount,
              pattern_type: 'layering_chain',
            })
          );
        }
      }
      if (txnsAcc.length >= 4) return;
      const lastTxn = txnsAcc[txnsAcc.length - 1];
      for (const nxt of outMap.get(curr) ?? []) {
        if (nodesAcc.includes(nxt.to_acct)) continue;
        if (lastTxn) {
          const dtHours = (nxt.epoch_ms - lastTxn.epoch_ms) / 3600000;
          const ratio = nxt.amount / lastTxn.amount;
          if (dtHours < 0 || dtHours > 24 || ratio < 0.82 || ratio > 1.05) {
            continue;
          }
        } else if (nxt.amount < 10000) {
          continue;
        }
        buildChains(nxt.to_acct, [...nodesAcc, nxt.to_acct], [...txnsAcc, nxt]);
      }
    };

    for (const st of candidateStarts) {
      buildChains(st, [st], []);
    }

    // Keep longest non-redundant layering chains (up to top 3)
    layeringPaths.sort((a, b) => b.txn_ids.length - a.txn_ids.length);
    const filteredLayering = layeringPaths.slice(0, 3);

    return {
      account_id: accountId,
      unique_in_degree: uniqueIn.size,
      unique_out_degree: uniqueOut.size,
      burst_72h_in_degree: burstIn.degree,
      burst_72h_out_degree: burstOut.degree,
      inbound_txn_ids: inTxns.map((t) => t.txn_id),
      outbound_txn_ids: outTxns.map((t) => t.txn_id),
      is_fan_out_hub: isFanOut,
      is_fan_in_hub: isFanIn,
      scatter_gather_paths: scatterGatherPaths,
      layering_paths: filteredLayering,
      hub_paths: hubPaths,
    };
  }

  shortestPath(
    fromAcct: string,
    toAcct: string
  ): { found: boolean; account_ids: string[]; txn_ids: string[] } {
    if (!this.graph.hasNode(fromAcct) || !this.graph.hasNode(toAcct)) {
      return { found: false, account_ids: [], txn_ids: [] };
    }
    if (fromAcct === toAcct) {
      return { found: true, account_ids: [fromAcct], txn_ids: [] };
    }

    const prev = new Map<string, { parent: string; txnId: string }>();
    const visited = new Set<string>([fromAcct]);
    const queue: string[] = [fromAcct];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      let reached = false;
      this.graph.forEachOutEdge(curr, (edgeKey, _attrs, _src, dst) => {
        if (!visited.has(dst)) {
          visited.add(dst);
          prev.set(dst, { parent: curr, txnId: edgeKey });
          if (dst === toAcct) {
            reached = true;
          } else {
            queue.push(dst);
          }
        }
      });
      if (reached) break;
    }

    if (!prev.has(toAcct)) {
      return { found: false, account_ids: [], txn_ids: [] };
    }

    const accountIds: string[] = [toAcct];
    const txnIds: string[] = [];
    let walk = toAcct;
    while (walk !== fromAcct) {
      const step = prev.get(walk)!;
      txnIds.unshift(step.txnId);
      accountIds.unshift(step.parent);
      walk = step.parent;
    }

    return { found: true, account_ids: accountIds, txn_ids: txnIds };
  }

  communityOf(accountId: string): CommunityResult {
    const cid = this.communityByAccount.get(accountId) ?? 'COMM-000';
    const members = this.membersByCommunity.get(cid) ?? [accountId];
    return {
      account_id: accountId,
      community_id: cid,
      community_size: members.length,
      member_account_ids: members,
    };
  }

  centrality(accountId: string): CentralityResult {
    const ego = this.egoNetwork(accountId, 2);
    const n = Math.max(2, ego.nodes.length);
    const inPeers = new Set(
      ego.edges.filter((e) => e.to_acct === accountId).map((e) => e.from_acct)
    );
    const outPeers = new Set(
      ego.edges.filter((e) => e.from_acct === accountId).map((e) => e.to_acct)
    );
    const allPeers = new Set([...inPeers, ...outPeers]);
    const degreeCentrality = Math.round((allPeers.size / (n - 1)) * 1000) / 1000;

    // Local betweenness centrality over 2-hop ego subgraph (Brandes exact on local subgraph)
    const nodeIds = ego.nodes.map((x) => x.account_id);
    const adj = new Map<string, string[]>();
    for (const id of nodeIds) adj.set(id, []);
    for (const e of ego.edges) {
      const arr = adj.get(e.from_acct) ?? [];
      if (!arr.includes(e.to_acct)) arr.push(e.to_acct);
      adj.set(e.from_acct, arr);
    }

    let targetBetweenness = 0;
    for (const s of nodeIds) {
      if (s === accountId) continue;
      const stack: string[] = [];
      const pred = new Map<string, string[]>();
      const sigma = new Map<string, number>();
      const dist = new Map<string, number>();
      for (const v of nodeIds) {
        pred.set(v, []);
        sigma.set(v, 0);
        dist.set(v, -1);
      }
      sigma.set(s, 1);
      dist.set(s, 0);
      const q: string[] = [s];
      while (q.length > 0) {
        const v = q.shift()!;
        stack.push(v);
        for (const w of adj.get(v) ?? []) {
          if (dist.get(w)! < 0) {
            q.push(w);
            dist.set(w, dist.get(v)! + 1);
          }
          if (dist.get(w) === dist.get(v)! + 1) {
            sigma.set(w, sigma.get(w)! + sigma.get(v)!);
            pred.get(w)!.push(v);
          }
        }
      }
      const delta = new Map<string, number>();
      for (const v of nodeIds) delta.set(v, 0);
      while (stack.length > 0) {
        const w = stack.pop()!;
        for (const v of pred.get(w)!) {
          const sw = sigma.get(w) || 1;
          const contrib = (sigma.get(v)! / sw) * (1 + delta.get(w)!);
          delta.set(v, delta.get(v)! + contrib);
        }
        if (w === accountId && w !== s) {
          targetBetweenness += delta.get(w)!;
        }
      }
    }

    const normDenom = (n - 1) * (n - 2);
    const normBetweenness =
      normDenom > 0 ? Math.round((targetBetweenness / normDenom) * 1000) / 1000 : 0;

    return {
      account_id: accountId,
      in_degree: inPeers.size,
      out_degree: outPeers.size,
      degree_centrality: degreeCentrality,
      betweenness_centrality: normBetweenness,
    };
  }
}
