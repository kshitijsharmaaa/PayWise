import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import { Box3, LoopRepeat, MathUtils } from 'three';
import WebGL from 'three/addons/capabilities/WebGL.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import ProfessionalWalkers from './ProfessionalWalkers';

const characters = [
  { id: 'female', src: '/characters/female-professional.glb', direction: 'right', duration: 9.8, phase: 0.08, lane: 0.3 },
  { id: 'male', src: '/characters/male-professional.glb', direction: 'left', duration: 11.6, phase: 0.56, lane: -0.3 },
];

class CharacterLoadBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    this.props.onFailure(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

class CanvasErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    this.props.onUnavailable(error);
  }

  render() {
    return this.state.failed ? <div className="pw-webgl-fallback" aria-hidden="true" /> : this.props.children;
  }
}

function CameraAim() {
  const { camera } = useThree();

  useLayoutEffect(() => {
    camera.lookAt(0, 1.05, 0);
    camera.updateProjectionMatrix();
  }, [camera]);

  return null;
}

function CharacterModel({ character, reducedMotion, onLoaded, onReady, onFailure }) {
  const root = useRef(null);
  const gltf = useGLTF(character.src);
  const modelScene = useMemo(() => {
    const scene = clone(gltf.scene);
    scene.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return scene;
  }, [gltf.scene]);
  const { actions } = useAnimations(gltf.animations, root);
  const walkClip = gltf.animations.find((clip) => /walk/i.test(clip.name));
  const walkAction = walkClip ? actions[walkClip.name] : null;
  const modelFit = useMemo(() => {
    const bounds = new Box3().setFromObject(modelScene);
    const height = bounds.max.y - bounds.min.y;
    const scale = height > 0 ? 2.15 / height : 1;
    return { scale, floorOffset: -bounds.min.y * scale };
  }, [modelScene]);
  const { camera, size } = useThree();

  useEffect(() => {
    onLoaded({
      id: character.id,
      walkFound: Boolean(walkClip),
    });
  }, [character.id, character.src, modelScene, onLoaded, walkClip]);

  useEffect(() => {
    if (!walkAction) {
      onFailure(new Error(`${character.src} has no animation clip named "walk"`));
      return undefined;
    }

    walkAction.reset();
    walkAction.setLoop(LoopRepeat, Infinity);
    walkAction.paused = reducedMotion;
    walkAction.play();
    onReady();

    return () => walkAction.stop();
  }, [character.src, onFailure, onReady, reducedMotion, walkAction]);

  useFrame(({ clock }) => {
    if (!root.current) return;

    if (reducedMotion) {
      root.current.position.set(character.direction === 'right' ? -0.75 : 0.75, 0, character.lane);
      return;
    }

    const perspective = camera;
    const fov = perspective.isPerspectiveCamera ? MathUtils.degToRad(perspective.fov) : Math.PI / 6;
    const aspect = size.width / Math.max(size.height, 1);
    const halfWidth = perspective.position.z * Math.tan(fov / 2) * aspect;
    const span = halfWidth + 1.25;
    const progress = ((clock.elapsedTime / character.duration) + character.phase) % 1;
    const x = character.direction === 'right'
      ? -span + (progress * span * 2)
      : span - (progress * span * 2);

    root.current.position.set(x, 0, character.lane);
  });

  if (!walkAction) return null;

  const yaw = character.direction === 'right' ? Math.PI / 2 : -Math.PI / 2;

  return (
    <group ref={root}>
      <group rotation={[0, yaw, 0]}>
        <group position={[0, modelFit.floorOffset, 0]} scale={modelFit.scale}>
          <primitive object={modelScene} />
        </group>
      </group>
    </group>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  return reduced;
}

export default function LoginCharacterScene({ onFallbackChange }) {
  const [status, setStatus] = useState({
    female: { glb: 'loading', ready: false },
    male: { glb: 'loading', ready: false },
  });
  const [webglAvailable, setWebglAvailable] = useState(() => (
    typeof document !== 'undefined' && WebGL.isWebGL2Available()
  ));
  const [renderer, setRenderer] = useState(null);
  const reducedMotion = useReducedMotion();

  const markLoaded = useCallback(({ id, walkFound }) => {
    setStatus((current) => ({
      ...current,
      [id]: { ...current[id], glb: walkFound ? 'loaded' : 'failed' },
    }));
  }, []);
  const markReady = useCallback((id) => () => {
    setStatus((current) => ({ ...current, [id]: { ...current[id], ready: true } }));
  }, []);
  const markFailed = useCallback((id) => () => {
    setStatus((current) => ({
      ...current,
      [id]: { ...current[id], glb: current[id].glb === 'loaded' ? 'loaded' : 'failed', ready: false },
    }));
  }, []);
  const markWebGLUnavailable = useCallback(() => setWebglAvailable(false), []);
  const handleCreated = useCallback(({ gl }) => setRenderer(gl), []);
  const fallbackVisible = !webglAvailable || !status.female.ready || !status.male.ready;

  useEffect(() => {
    onFallbackChange?.(fallbackVisible);
  }, [fallbackVisible, onFallbackChange]);

  useEffect(() => {
    if (!renderer) return undefined;

    const handleLost = (event) => {
      event.preventDefault();
      setWebglAvailable(false);
    };
    const handleRestored = () => setWebglAvailable(true);
    const canvas = renderer.domElement;

    canvas.addEventListener('webglcontextlost', handleLost);
    canvas.addEventListener('webglcontextrestored', handleRestored);
    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
    };
  }, [renderer]);

  const renderCanvas = webglAvailable && Object.values(status).some((value) => value.glb !== 'failed');

  return (
    <div className="pw-login-character-stage" role="img" aria-label="Login character animation">
      {renderCanvas && (
        <CanvasErrorBoundary onUnavailable={markWebGLUnavailable}>
          <Canvas
            className="pw-login-character-canvas"
            aria-hidden="true"
            camera={{ position: [0, 2.1, 9], fov: 25, near: 0.1, far: 40 }}
            dpr={[1, 1.5]}
            frameloop={reducedMotion ? 'demand' : 'always'}
            gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
            shadows
            onCreated={handleCreated}
          >
            <CameraAim />
            <ambientLight intensity={1.25} />
            <hemisphereLight args={['#fff9ee', '#827c69', 1.15]} />
            <directionalLight
              castShadow
              position={[-3.5, 7, 5]}
              intensity={2.2}
              color="#fff2dd"
              shadow-mapSize-width={768}
              shadow-mapSize-height={768}
              shadow-camera-left={-7}
              shadow-camera-right={7}
              shadow-camera-top={5}
              shadow-camera-bottom={-1}
              shadow-bias={-0.00015}
            />
            <directionalLight position={[4, 3, -3]} intensity={0.8} color="#e7d6c4" />
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
              <planeGeometry args={[30, 8]} />
              <shadowMaterial transparent opacity={0.16} />
            </mesh>
            {characters.map((character) => (
              <CharacterLoadBoundary key={character.id} onFailure={markFailed(character.id)}>
                <Suspense fallback={null}>
                  <CharacterModel
                    character={character}
                    reducedMotion={reducedMotion}
                    onLoaded={markLoaded}
                    onReady={markReady(character.id)}
                    onFailure={markFailed(character.id)}
                  />
                </Suspense>
              </CharacterLoadBoundary>
            ))}
          </Canvas>
        </CanvasErrorBoundary>
      )}
      {fallbackVisible && (
        <ProfessionalWalkers
          showFemale={!status.female.ready || !webglAvailable}
          showMale={!status.male.ready || !webglAvailable}
        />
      )}
    </div>
  );
}
