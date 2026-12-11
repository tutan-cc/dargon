import type { ParamValues } from '../types/live2d';

export const arkitGroups = {
  '双眼': [
    'eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft',
    'eyeSquintLeft', 'eyeWideLeft', 'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight',
    'eyeLookOutRight', 'eyeLookUpRight', 'eyeSquintRight', 'eyeWideRight',
  ],
  '眉、脸颊、鼻子': [
    'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
    'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'noseSneerLeft', 'noseSneerRight',
  ],
  '下颌和舌头': ['jawForward', 'jawLeft', 'jawRight', 'jawOpen', 'tongueOut'],
  '嘴唇': [
    'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight',
    'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
    'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight',
    'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
    'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft', 'mouthLowerDownRight',
    'mouthUpperUpLeft', 'mouthUpperUpRight',
  ],
} as const;

export type ArkitChannel = (typeof arkitGroups)[keyof typeof arkitGroups][number];
export const arkitChannels = Object.values(arkitGroups).flat();
export type ArkitFrame = Partial<Record<ArkitChannel, number>>;

const limit = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));

export function mapArkitFrame(frame: ArkitFrame, target: ParamValues): void {
  const value = (name: ArkitChannel) => {
    const n = frame[name];
    return typeof n === 'number' && Number.isFinite(n) ? limit(n) : 0;
  };
  const b = value;
  const smile = b('mouthSmileLeft') + b('mouthSmileRight');
  const frown = b('mouthFrownLeft') + b('mouthFrownRight');
  const press = b('mouthPressLeft') + b('mouthPressRight');
  const stretch = b('mouthStretchLeft') + b('mouthStretchRight');
  const dimple = b('mouthDimpleLeft') + b('mouthDimpleRight');
  const roll = b('mouthRollLower') + b('mouthRollUpper');
  const shrug = b('mouthShrugLower') + b('mouthShrugUpper');
  const lower = b('mouthLowerDownLeft') + b('mouthLowerDownRight');
  const upper = b('mouthUpperUpLeft') + b('mouthUpperUpRight');
  const sneerL = b('noseSneerRight');
  const sneerR = b('noseSneerLeft');
  const tongue = b('tongueOut');

  // ARKit labels the performer's side. The character rig labels screen sides.
  target.ParamEyeLOpen = limit(1 - b('eyeBlinkRight') - b('eyeSquintRight') * 0.52 + b('eyeWideRight') * 0.25, 0, 1.25);
  target.ParamEyeROpen = limit(1 - b('eyeBlinkLeft') - b('eyeSquintLeft') * 0.52 + b('eyeWideLeft') * 0.25, 0, 1.25);
  target.ParamEyeLSmile = limit(b('eyeSquintRight') * 0.82 + b('mouthSmileRight') * 0.32 + sneerL * 0.22);
  target.ParamEyeRSmile = limit(b('eyeSquintLeft') * 0.82 + b('mouthSmileLeft') * 0.32 + sneerR * 0.22);
  target.ParamEyeBallX = limit((b('eyeLookOutLeft') + b('eyeLookInRight') - b('eyeLookInLeft') - b('eyeLookOutRight')) * 0.56, -1, 1);
  target.ParamEyeBallY = limit((b('eyeLookUpLeft') + b('eyeLookUpRight') - b('eyeLookDownLeft') - b('eyeLookDownRight')) * 0.56, -1, 1);
  target.ParamBrowLY = limit(b('browInnerUp') * 0.52 + b('browOuterUpRight') * 0.88 - b('browDownRight') - sneerL * 0.30, -1, 1);
  target.ParamBrowRY = limit(b('browInnerUp') * 0.52 + b('browOuterUpLeft') * 0.88 - b('browDownLeft') - sneerR * 0.30, -1, 1);
  target.ParamBrowLAngle = limit(b('browInnerUp') * 0.62 - b('browOuterUpRight') * 0.4 - b('browDownRight') * 0.48, -1, 1);
  target.ParamBrowRAngle = limit(b('browInnerUp') * 0.62 - b('browOuterUpLeft') * 0.4 - b('browDownLeft') * 0.48, -1, 1);
  target.ParamMouthOpenY = limit(b('jawOpen') * 0.92 + b('jawForward') * 0.19 + lower * 0.26 + upper * 0.18 +
    b('mouthFunnel') * 0.30 + tongue * 0.63 - b('mouthClose') * 1.12 - press * 0.20);
  target.ParamMouthForm = limit(0.25 + smile * 0.56 - frown * 0.68 + stretch * 0.27 +
    dimple * 0.24 - shrug * 0.27 - roll * 0.29 - press * 0.35 - b('mouthClose') * 0.21, -1, 1);
  target.ParamMouthFunnel = limit(b('mouthFunnel') + b('jawForward') * 0.29);
  target.ParamMouthPucker = limit(b('mouthPucker') + roll * 0.25 + shrug * 0.24);
  target.ParamMouthX = limit(b('mouthRight') - b('mouthLeft') + (b('jawRight') - b('jawLeft')) * 0.78 +
    (b('mouthSmileRight') - b('mouthSmileLeft')) * 0.30 + (b('mouthDimpleRight') - b('mouthDimpleLeft')) * 0.22, -1, 1);
  target.ParamCheekPuff = limit(b('cheekPuff') + shrug * 0.17);
  target.ParamCheek = limit(0.12 + smile * 0.24 + b('cheekPuff') * 0.20 +
    (b('cheekSquintLeft') + b('cheekSquintRight')) * 0.34 + (sneerL + sneerR) * 0.19);
}
