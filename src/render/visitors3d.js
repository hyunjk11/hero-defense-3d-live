// 특별한 손님 모델 고르기 (data/visitors.js 의 kind)
import { makeBeetle, makeTurtle, makeWorm } from './visitors-ground.js';
import { makePhoenix, makeRedDragon, makeWhale } from './visitors-air.js';

const MAKE = {
  worm: makeWorm,
  beetle: makeBeetle,
  turtle: makeTurtle,
  dragon: makeRedDragon,
  phoenix: makePhoenix,
  whale: makeWhale,
};
export const makeVisitorEnemy = E => MAKE[E.kind]();
