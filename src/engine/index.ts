// Public API of the rules engine. The UI (and later the multiplayer server) imports only from here.
export * from './types';
export * from './rules';
export * from './cards';
export { createGame, getLegalActions, applyAction, actionKey, canEnterBattle, other } from './engine';
export type { CreateGameOptions } from './engine';
export { projectState, HIDDEN } from './projection';
export { chooseAction } from './ai';
