// 헬 계약: 지금 판에 걸린 계약 (헬 스테이지가 아니면 항상 빈 목록)
import { G } from './state.js';
import { STAGE } from './grid.js';
export const activePacts = () => (STAGE?.inferno && Array.isArray(G.pacts) ? G.pacts : []);
