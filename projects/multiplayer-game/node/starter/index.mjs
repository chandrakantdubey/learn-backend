import net from 'node:net';

export const CONFIG = {
  PLAYER_SPEED: 200, PLAYER_RADIUS: 15, BULLET_SPEED: 500, BULLET_TTL_TICKS: 40,
  BULLET_DAMAGE: 25, MAX_HP: 100, SHOT_COOLDOWN_TICKS: 5, RESPAWN_TICKS: 40, VIEW_RADIUS: 300,
};

export function createRng(seed) {
  throw new Error('TODO: createRng');
}

export function createWorld({ width = 1000, height = 1000, seed = 1, tickMs = 50 } = {}) {
  return {
    join(id, name, spawn) { throw new Error('TODO: join'); },
    leave(id) { throw new Error('TODO: leave'); },
    input(id, message) { throw new Error('TODO: input'); },
    tick() { throw new Error('TODO: tick'); },
    snapshot(id) { throw new Error('TODO: snapshot'); },
    state() { throw new Error('TODO: state'); },
  };
}

export function createGameServer({ tickMs = 50, seed = 1, width = 1000, height = 1000 } = {}) {
  throw new Error('TODO: createGameServer');
}
