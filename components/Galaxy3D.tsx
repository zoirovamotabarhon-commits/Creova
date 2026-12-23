import React, { useCallback, useEffect, useRef, useState } from "react";
import { PanResponder, Platform, StyleSheet, Text, View } from "react-native";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { useTranslation } from "react-i18next";

const VERTEX = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uLook;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
                 mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
                 mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float sphere(vec3 ro, vec3 rd, vec3 center, float radius) {
  vec3 oc = ro-center;
  float b = dot(oc,rd), c = dot(oc,oc)-radius*radius;
  float h = b*b-c;
  if(h<0.0) return -1.0;
  float t = -b-sqrt(h);
  return t>0.0?t:-b+sqrt(h);
}
vec3 planetColor(vec3 p, vec3 base, float seed) {
  float n = noise(p*5.0+vec3(seed))+0.45*noise(p*13.0-vec3(seed));
  return base*(0.42+0.8*n);
}
void main() {
  vec2 uv=(vUv-0.5)*vec2(uResolution.x/uResolution.y,1.0);
  float yaw=uLook.x*0.9 + sin(uTime*0.035)*0.08;
  float pitch=uLook.y*0.65 + 0.12*sin(uTime*0.025);
  vec3 ro=vec3(0.0, 0.25, 5.8);
  vec3 rd=normalize(vec3(uv*1.18,-1.55));
  float cy=cos(yaw), sy=sin(yaw), cp=cos(pitch), sp=sin(pitch);
  rd=vec3(cy*rd.x+sy*rd.z, cp*rd.y-sp*(-sy*rd.x+cy*rd.z), sp*rd.y+cp*(-sy*rd.x+cy*rd.z));
  ro=vec3(cy*ro.x+sy*ro.z, cp*ro.y-sp*(-sy*ro.x+cy*ro.z), sp*ro.y+cp*(-sy*ro.x+cy*ro.z));

  vec3 col=vec3(0.003,0.006,0.018);
  // Deep-space stars, fixed in 3D so they shift with camera movement.
  vec3 starGrid=rd*420.0;
  vec3 cell=floor(starGrid);
  vec3 local=fract(starGrid);
  float star=hash(cell);
  vec3 starPoint=vec3(hash(cell+vec3(1.7)),hash(cell+vec3(3.1)),hash(cell+vec3(5.3)));
  float twinkle=0.55+0.45*sin(uTime*1.7+star*90.0);
  float starDot=(1.0-smoothstep(0.012,0.045,length(local-starPoint)))*step(0.992,star)*twinkle;
  col+=starDot*vec3(0.62,0.78,1.0)*1.8;
  float neb=noise(rd*18.0+vec3(0.0,uTime*0.006,0.0));
  float neb2=noise(rd*34.0-vec3(2.0,0.0,1.0));
  col+=vec3(0.035,0.075,0.22)*pow(max(neb-0.43,0.0),2.0)*2.8;
  col+=vec3(0.19,0.035,0.25)*pow(max(neb2-0.48,0.0),2.0)*2.0;

  // Spiral galaxy disk: true ray/plane intersection and 3D depth.
  float diskT=(-0.10-ro.y)/rd.y;
  if(diskT>0.0 && diskT<24.0) {
    vec3 q=ro+rd*diskT;
    float r=length(q.xz);
    float a=atan(q.z,q.x);
    float spiral=0.5+0.5*cos(a*3.0-r*3.8+uTime*0.09);
    float arms=pow(spiral,7.0);
    float dust=noise(vec3(q.xz*2.2,uTime*0.012));
    float density=exp(-r*0.52)*smoothstep(0.0,0.45,r)*exp(-abs(q.y)*2.0);
    vec3 gas=mix(vec3(0.06,0.18,0.55),vec3(0.72,0.23,0.72),spiral);
    gas=mix(gas,vec3(1.0,0.63,0.28),exp(-r*4.0));
    col+=gas*density*(0.10+arms*0.75)* (0.5+dust);
    float dustLane=smoothstep(0.50,0.78,noise(vec3(q.xz*4.0,2.0)));
    col*=1.0-0.32*density*dustLane;
  }

  // Glowing galactic core and event horizon.
  float coreT=sphere(ro,rd,vec3(0.0,0.0,0.0),0.48);
  if(coreT>0.0) {
    vec3 p=ro+rd*coreT;
    vec3 n=normalize(p);
    float light=max(dot(n,normalize(vec3(-0.5,0.8,1.0))),0.0);
    col=mix(vec3(0.008,0.012,0.035),vec3(0.12,0.38,0.95),pow(light,2.0));
    col+=vec3(0.15,0.45,1.0)*pow(1.0-abs(dot(n,rd)),5.0);
  }
  float halo=exp(-abs(length(ro+rd*4.0)-0.52)*13.0);
  col+=vec3(0.18,0.42,1.0)*halo*0.22;

  // Three dimensional planets with lit spherical surfaces.
  float orbitA=uTime*0.16;
  vec3 pc=vec3(cos(orbitA)*1.72,0.52,sin(orbitA)*1.72-0.15);
  float pt=sphere(ro,rd,pc,0.34);
  if(pt>0.0) {
    vec3 p=ro+rd*pt, n=normalize(p-pc);
    float l=max(dot(n,normalize(vec3(-0.6,0.8,1.0))),0.0);
    vec3 base=planetColor(n,vec3(0.12,0.52,0.82),2.0);
    col=mix(vec3(0.008,0.015,0.045),base*(0.18+1.5*l),smoothstep(-0.15,0.2,l));
    col+=pow(max(0.0,1.0-abs(dot(n,rd))),3.0)*vec3(0.1,0.55,1.0)*0.4;
  }
  float orbitB=uTime*0.105+2.0;
  vec3 pc2=vec3(cos(orbitB)*2.05,-0.58,sin(orbitB)*2.05-0.35);
  float p2=sphere(ro,rd,pc2,0.22);
  if(p2>0.0) {
    vec3 n=normalize(ro+rd*p2-pc2);
    float l=max(dot(n,normalize(vec3(0.7,0.4,1.0))),0.0);
    col=planetColor(n,vec3(0.78,0.26,0.12),5.0)*(0.16+1.5*l);
  }
  float orbitC=uTime*0.07+4.0;
  vec3 pc3=vec3(cos(orbitC)*2.8,1.15,sin(orbitC)*2.8-0.65);
  float p3=sphere(ro,rd,pc3,0.15);
  if(p3>0.0) {
    vec3 n=normalize(ro+rd*p3-pc3);
    float l=max(dot(n,normalize(vec3(-0.3,0.8,1.0))),0.0);
    col=planetColor(n,vec3(0.35,0.72,0.48),8.0)*(0.18+1.5*l);
  }

  // Subtle cinematic bloom and vignette.
  col=col/(1.0+col*0.45);
  float vign=1.0-0.38*dot(vUv-0.5,vUv-0.5);
  col*=vign;
  gl_FragColor=vec4(pow(max(col,0.0),vec3(0.88)),1.0);
}`;

type Props = { height?: number };
export default function Galaxy3D({ height = 390 }: Props) {
  const { t } = useTranslation();
  const look = useRef({ x: 0, y: 0 });
  const frameRef = useRef<number | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, []);
  const pan = useRef({ x: 0, y: 0 });
  const [responder, setResponder] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  // Diagnostic safety gate: avoid mounting native GLView on Android until device crash is isolated.
  // The full 3D renderer remains intact and can be re-enabled after native compatibility is verified.
  const [glFailed, setGlFailed] = useState(Platform.OS === "android");
  useEffect(() => {
    setResponder(PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.15 && Math.abs(gesture.dx) > 5,
      onPanResponderGrant: () => { pan.current = { ...look.current }; },
      onPanResponderMove: (_event, gesture) => {
        look.current = {
          x: Math.max(-1.2, Math.min(1.2, pan.current.x + gesture.dx / 260)),
          y: Math.max(-0.8, Math.min(0.8, pan.current.y + gesture.dy / 260)),
        };
      },
    }));
  }, []);

  const onContextCreate = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Unable to create galaxy shader");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(message || "Galaxy shader compilation failed");
      }
      return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!program) throw new Error("Unable to create galaxy program");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || "Galaxy shader link failed");
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const resolution = gl.getUniformLocation(program, "uResolution");
    const time = gl.getUniformLocation(program, "uTime");
    const camera = gl.getUniformLocation(program, "uLook");
    const start = Date.now();
    const draw = () => {
      if (!alive.current) return;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(time, (Date.now() - start) / 1000);
      gl.uniform2f(camera, look.current.x, look.current.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.endFrameEXP();
      frameRef.current = requestAnimationFrame(draw);
    };
    draw();
    } catch (error) {
      console.warn("CREOVA galaxy renderer unavailable:", error);
      setGlFailed(true);
    }
  }, []);

  return (
    <View style={[styles.frame, { height }]} {...(responder?.panHandlers ?? {})}>
      {!glFailed ? (
        <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      ) : (
        <View pointerEvents="none" style={styles.safeFallback}>
          <Text style={styles.fallbackStars}>✦   ·     ✧       ·   ✦</Text>
          <Text style={styles.fallbackGalaxy}>CREOVA</Text>
          <Text style={styles.fallbackStars}>·      ✧   ·      ✦</Text>
        </View>
      )}
      <View pointerEvents="none" style={styles.label}>
        <Text style={styles.kicker}>{t("home.galaxyKicker", "CREOVA • DEEP SPACE")}</Text>
        <Text style={styles.instruction}>{t("home.galaxyInstruction", "TAP THE GALAXY, EXPLORE THE UNIVERSE")}</Text>
      </View>
      <View pointerEvents="none" style={styles.corner}><Text style={styles.cornerText}>{glFailed ? t("home.safeMode", "3D / SAFE MODE") : t("home.live3d", "3D / LIVE")}</Text></View>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { width: "100%", overflow: "hidden", borderRadius: 24, backgroundColor: "#02040D", borderWidth: 1, borderColor: "#1B3158" },
  safeFallback: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: "#030817" },
  fallbackStars: { color: "#8DBBEB", fontSize: 18, letterSpacing: 8, marginVertical: 12 },
  fallbackGalaxy: { color: "#D6E9FF", fontSize: 27, fontWeight: "900", letterSpacing: 9, textShadowColor: "#387DFF", textShadowRadius: 18 },
  label: { position: "absolute", bottom: 15, left: 0, right: 0, alignItems: "center" },
  kicker: { color: "#C7DFFF", fontSize: 9, fontWeight: "900", letterSpacing: 2.2, textShadowColor: "#387DFF", textShadowRadius: 10 },
  instruction: { color: "#819FC8", fontSize: 7, fontWeight: "800", letterSpacing: 1.1, marginTop: 5 },
  corner: { position: "absolute", top: 12, right: 12, borderWidth: 1, borderColor: "#5275A0", backgroundColor: "#071326CC", borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  cornerText: { color: "#B8D7FF", fontSize: 8, fontWeight: "900", letterSpacing: 1 },
});
