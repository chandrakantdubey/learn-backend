// Implement a Raft node. See the project README for the contract.
export function createNode({
  id,
  peers,
  send,
  storage,
  random = Math.random,
  electionTimeoutMs = [150, 300],
  heartbeatMs = 50,
  apply = () => {},
}) {
  throw new Error('TODO: createNode');
}
