import { useEffect, useRef, useState } from 'react';
import { findCharacterPack } from './characters/registry';
import { parseRigManifest } from './characters/parseRig';
import { arkitChannels, arkitGroups, mapArkitFrame, type ArkitFrame } from './engine/arkitControls';
import { WebcamFaceTracker } from './engine/faceTracker';
import { Live2DPhysicsEngine } from './engine/physics';
import { Live2DWebGLRenderer } from './engine/webglRenderer';
import { createDefaultParams, type ParamValues, type PhysicsConfig } from './types/live2d';
import './dragonkid-review.css';

const motions = { idle: '自然待机', glance: '左右张望', greet: '点头招呼', sway: '身体重心摆动' } as const;
type Motion = keyof typeof motions;

const physics: PhysicsConfig = {
  enabled: true, hairStiffness: 1.08, hairDamping: 0.81, eyeJellyIntensity: 0.45,
  clothIntensity: 0.55, earBounce: 0.75, bustIntensity: 0, bustSoftness: 1,
  breathEnabled: true, breathSpeed: 0.85, breathAmp: 0.44,
  autoBlink: true, blinkInterval: 4.2, ledPulse: false,
};

const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

function driveBody(params: ParamValues, motion: Motion, t: number) {
  const idle = Math.sin(t * 1.12);
  params.ParamBodyAngleX = 1.15 * idle;
  params.ParamBodyAngleZ = 0.65 * idle;
  params.ParamAngleX = 1.4 * Math.sin(t * 0.86 - 0.2);
  params.ParamArmL = 0.025 * idle;
  params.ParamArmR = -0.025 * idle;

  if (motion === 'glance') {
    const phase = t % 6.4;
    const look = ease((phase - 0.35) / 0.55) - 2 * ease((phase - 2.35) / 0.9) + ease((phase - 4.65) / 0.9);
    params.ParamEyeBallX = look * 0.61;
    params.ParamAngleX += look * 13;
    params.ParamBodyAngleX += look * 4;
    params.ParamBodyAngleZ -= look * 2;
  }
  if (motion === 'greet') {
    const phase = t % 5.4;
    const anticipation = ease((phase - 0.24) / 0.24) - ease((phase - 0.55) / 0.22);
    const nod = ease((phase - 0.54) / 0.30) - ease((phase - 0.92) / 0.52);
    const gesture = ease((phase - 0.38) / 0.58) - ease((phase - 1.60) / 0.87);
    params.ParamAngleY = anticipation * 4 - nod * 12;
    params.ParamBodyAngleY = -nod * 4;
    params.ParamBodyAngleZ += gesture * 3.2;
    params.ParamArmR -= gesture * 0.46;
    params.ParamArmL += gesture * 0.09;
    params.ParamMouthForm += gesture * 0.52;
    params.ParamEyeLSmile += gesture * 0.28;
    params.ParamEyeRSmile += gesture * 0.28;
  }
  if (motion === 'sway') {
    const sway = Math.sin(t * 1.55) * ease(t / 0.55);
    const follow = Math.sin(t * 1.55 - 0.29) * ease(t / 0.55);
    params.ParamBodyAngleX += sway * 6.3;
    params.ParamBodyAngleZ += sway * 5.4;
    params.ParamAngleZ = -follow * 2.8;
    params.ParamArmL += follow * 0.22;
    params.ParamArmR -= follow * 0.22;
  }
}

export function DragonKidReview() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackerRef = useRef<WebcamFaceTracker | null>(null);
  const [camera, setCamera] = useState<'off' | 'loading' | 'on'>('off');
  const [cameraError, setCameraError] = useState('');
  const controls = useRef<{ motion: Motion; started: number; coefficients: ArkitFrame }>({
    motion: 'idle', started: performance.now(), coefficients: {},
  });
  const [motion, setMotion] = useState<Motion>('idle');
  const [coefficients, setCoefficients] = useState<ArkitFrame>({});
  const [status, setStatus] = useState('正在加载小龙人…');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    let frame = 0;
    let renderer: Live2DWebGLRenderer | undefined;
    const dynamics = new Live2DPhysicsEngine();
    const params = createDefaultParams();
    const defaults = createDefaultParams();
    const eased = createDefaultParams();
    let last = performance.now();

    async function start() {
      try {
        const pack = findCharacterPack(new URLSearchParams(window.location.search).get('char') ?? undefined);
        if (!pack) throw new Error('小龙人角色包未安装。');
        const response = await fetch(pack.rigUrl);
        if (!response.ok) throw new Error(`角色文件加载失败（HTTP ${response.status}）`);
        const manifest = parseRigManifest(await response.json(), pack.id);
        if (!active || !canvas) return;
        renderer = new Live2DWebGLRenderer(canvas);
        await renderer.loadRig(manifest, pack.render);
        if (!active) return;
        setStatus('');
        const animate = (now: number) => {
          const dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
          last = now;
          const control = controls.current;
          Object.assign(params, defaults);
          const tracker = trackerRef.current;
          const tracked = tracker?.step({
            mode: 'webcam', mirror: false, privacyMode: true, smoothing: 0.4,
            headSensitivity: 0.74, eyeSensitivity: 1, mouthSensitivity: 1,
            showLandmarks: false, audioLipSync: false,
          });
          const trackingFace = !!tracked?.telemetry.faceDetected && !!tracked.params && !!tracker;
          const testingFace = Object.values(control.coefficients).some((weight) => weight > 0);
          if (testingFace) mapArkitFrame(control.coefficients, params);
          else if (trackingFace) {
            Object.assign(params, tracked.params);
            mapArkitFrame(tracker.getBlendshapes(), params);
          }
          else driveBody(params, control.motion, (now - control.started) / 1000);
          const blend = 1 - Math.exp(-14 * dt);
          for (const key of Object.keys(eased) as (keyof ParamValues)[]) {
            eased[key] += (params[key] - eased[key]) * blend;
          }
          renderer?.render(dynamics.update(dt, eased, physics, !testingFace && !trackingFace), {
            zoom: 0.87, panX: 0, panY: 0, backgroundStyle: 'transparent',
            showBounds: false, showMeshWireframe: false, showPivots: false,
          });
          frame = requestAnimationFrame(animate);
        };
        frame = requestAnimationFrame(animate);
      } catch (error) {
        if (active) setStatus(error instanceof Error ? error.message : String(error));
      }
    }
    void start();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      trackerRef.current?.stop();
      trackerRef.current = null;
      renderer?.dispose();
    };
  }, []);

  function updateFace(next: ArkitFrame) {
    controls.current.coefficients = next;
    setCoefficients(next);
  }

  async function toggleCamera() {
    if (trackerRef.current) {
      trackerRef.current.stop();
      trackerRef.current = null;
      setCamera('off');
      return;
    }
    if (!videoRef.current) return;
    setCameraError('');
    updateFace({});
    const tracker = new WebcamFaceTracker();
    trackerRef.current = tracker;
    setCamera('loading');
    try {
      await tracker.start(videoRef.current);
      if (trackerRef.current === tracker) setCamera('on');
    } catch (error) {
      if (trackerRef.current !== tracker) return;
      tracker.stop();
      trackerRef.current = null;
      setCamera('off');
      setCameraError(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <main className="dragon-review">
      <header><h1>小龙人 Live2D 验收</h1><a href="./?char=dragonkid&mode=demo">完整 Studio · 摄像头面捕 ↗</a></header>
      <section className="dragon-review-stage" aria-label="小龙人预览">
        <canvas ref={canvasRef} aria-label="小龙人 WebGL2 舞台" />
        <video ref={videoRef} hidden muted playsInline />
        {status && <p role="status">{status}</p>}
        <div className="dragon-review-motions" aria-label="身体动作">
          {(Object.entries(motions) as [Motion, string][]).map(([key, title]) => (
            <button key={key} aria-pressed={motion === key} onClick={() => {
              controls.current.motion = key;
              controls.current.started = performance.now();
              setMotion(key);
              updateFace({});
            }}>{title}</button>
          ))}
        </div>
      </section>
      <aside aria-label="面部通道">
        <div className="dragon-review-face-title"><h2>ARKit {arkitChannels.length} 通道</h2>
          <button onClick={() => updateFace({})}>重置</button>
        </div>
        <p>拖动滑块逐项检查。鼻翼、舌头等细节使用现有 2D 图层近似。</p>
        <div className="dragon-review-presets">
          <button onClick={() => void toggleCamera()}>{camera === 'off' ? '开启摄像头' : camera === 'loading' ? '取消启动' : '关闭摄像头'}</button>
          <button onClick={() => updateFace({ eyeBlinkLeft: 1, eyeBlinkRight: 1 })}>双眼闭合</button>
          <button onClick={() => updateFace({ eyeBlinkLeft: 1, mouthSmileRight: 0.72 })}>单眼眨眼</button>
          <button onClick={() => updateFace({ jawOpen: 0.46, mouthFunnel: 0.64, browInnerUp: 0.48 })}>惊讶</button>
        </div>
        {cameraError && <p role="alert">{cameraError}</p>}
        {Object.entries(arkitGroups).map(([group, names], index) => (
          <details key={group} open={index === 0 || undefined}>
            <summary>{group} · {names.length}</summary>
            {names.map((name) => (
              <label key={name}>
                <span>{name}</span><output>{(coefficients[name] ?? 0).toFixed(2)}</output>
                <input type="range" min="0" max="1" step="0.01" value={coefficients[name] ?? 0}
                  onChange={(event) => updateFace({ ...coefficients, [name]: Number(event.target.value) })} />
              </label>
            ))}
          </details>
        ))}
      </aside>
    </main>
  );
}
