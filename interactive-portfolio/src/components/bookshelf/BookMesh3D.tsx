'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSpring, animated } from '@react-spring/three';
import { Text } from '@react-three/drei';
import * as THREE from "three";
import { BookCategory } from '@/types/portfolio';
import { usePortfolioStore } from '@/store/usePortfolioStore';

interface BookMesh3DProps {
  book: BookCategory;
  index: number;
  totalBooks: number;
}

function createPagesTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F4EFE4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < canvas.height; y += 2) {
      const wave = Math.sin(y * 0.45) * 0.03;
      const baseAlpha = y % 4 === 0 ? 0.14 : 0.06;
      ctx.fillStyle = `rgba(38, 32, 24, ${Math.max(0.02, baseAlpha + wave)})`;
      ctx.fillRect(0, y, canvas.width, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.needsUpdate = true;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createRoundedCoverBoardGeometry(width: number, height: number, thickness: number, radius: number) {
  const r = Math.min(radius, width * 0.25, height * 0.25);
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const depth = Math.max(0.004, thickness);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createRoundedCoverGeometry(width: number, height: number, radius: number) {
  const r = Math.min(radius, width * 0.25, height * 0.25);
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ShapeGeometry(shape, 20);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + hw) / width, (y + hh) / height);
  }
  uv.needsUpdate = true;
  return geo;
}

function createConvexSpineGeometry(thickness: number, height: number, curveDepth: number): THREE.BufferGeometry {
  const segX = 32;
  const segY = 2;
  const halfT = thickness / 2;
  const halfH = height / 2;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = -halfH + v * height;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const nx = u * 2 - 1;
      const x = nx * halfT;
      const dome = Math.cos(nx * (Math.PI / 2));
      const hingePinch = Math.pow(Math.abs(nx), 4) * (curveDepth * 0.25);
      const z = Math.pow(dome, 0.85) * curveDepth - hingePinch;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const rowStride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = (iy + 1) * rowStride + ix;
      const d = c + 1;

      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function addPaperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.035) {
  ctx.save();
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = i % 2 === 0 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
}






function loadUnboundedFont(pxSize: number): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  const linkId = "unbounded-google-font-link";
  if (!document.getElementById(linkId)) {
    const link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Unbounded:wght@400;600&display=swap";
    document.head.appendChild(link);
  }
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  return Promise.all([
    document.fonts.ready,
    document.fonts.load(`400 ${pxSize}px "Unbounded"`).catch(() => []),
    document.fonts.load(`600 ${pxSize}px "Unbounded"`).catch(() => []),
  ]).then(() => undefined).catch(() => undefined);
}

function drawMotionSpineOnCanvas(canvas: HTMLCanvasElement, label: string, color: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "#3f434a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = (label || "MOTION GRAPHICS").toUpperCase();
  const maxTextWidth = canvas.height * 0.86;
  let fontSize = 54;
  ctx.font = `400 ${fontSize}px "Unbounded", sans-serif`;
  const measured = ctx.measureText(text).width;
  if (measured > maxTextWidth && measured > 0) {
    fontSize = Math.max(28, Math.floor(fontSize * (maxTextWidth / measured)));
    ctx.font = `400 ${fontSize}px "Unbounded", sans-serif`;
  }
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function createMotionSpineTexture(label: string, textColor: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1024;
  drawMotionSpineOnCanvas(canvas, label, textColor);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  loadUnboundedFont(54).then(() => {
    drawMotionSpineOnCanvas(canvas, label, textColor);
    tex.needsUpdate = true;
  });

  return tex;
}


function createEditorialPaperTexture(baseHex: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 미세한 종이/북클로스 그레인 입자
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const light = Math.random() > 0.5;
    ctx.fillStyle = light ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.04)";
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // 좌·우 가장자리 미세 음영으로 책등 두께감 강조
  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0, "rgba(0,0,0,0.09)");
  grad.addColorStop(0.14, "rgba(255,255,255,0.04)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.02)");
  grad.addColorStop(0.86, "rgba(0,0,0,0.04)");
  grad.addColorStop(1, "rgba(0,0,0,0.11)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function RoundedMotionSpineMesh({
  thickness,
  height,
  color,
  bulge,
  zPosition,
}: {
  thickness: number;
  height: number;
  color: string;
  bulge: number;
  zPosition: number;
}) {
  const geo = useMemo(() => {
    const halfW = thickness * 0.5;
    const edgeR = Math.min(halfW * 0.18, 0.022);
    const subtleArc = Math.max(0.028, Math.min(0.055, bulge * 0.65));
    const innerHalfW = Math.max(0.04, halfW - edgeR);
    const r = (innerHalfW * innerHalfW + subtleArc * subtleArc) / (2 * subtleArc);
    const thetaHalf = Math.asin(Math.min(0.95, innerHalfW / r));
    const segments = 48;

    const shape = new THREE.Shape();
    shape.moveTo(-halfW, 0);
    shape.quadraticCurveTo(-halfW, edgeR * 0.8, -innerHalfW, edgeR * 0.9);

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = Math.PI / 2 + thetaHalf - t * (thetaHalf * 2);
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r - (r - subtleArc);
      shape.lineTo(x, Math.max(edgeR * 0.85, y));
    }

    shape.quadraticCurveTo(halfW, edgeR * 0.8, halfW, 0);
    shape.closePath();

    const bevel = Math.min(0.008, edgeR * 0.35);
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.2, height - bevel * 2),
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: 32,
    });
    extrude.rotateX(-Math.PI / 2);
    extrude.translate(0, -height / 2 + bevel, 0);
    extrude.computeVertexNormals();
    return extrude;
  }, [thickness, height, bulge]);

  const paperTex = useMemo(() => createEditorialPaperTexture(color), [color]);

  useEffect(() => {
    return () => {
      geo.dispose();
      paperTex?.dispose();
    };
  }, [geo, paperTex]);

  return (
    <mesh geometry={geo} position={[0, 0, zPosition]} castShadow receiveShadow>
      <meshStandardMaterial
        color="#ffffff"
        map={paperTex}
        roughness={0.78}
        metalness={0.02}
      />
    </mesh>
  );
}

function MotionSpineLabelMesh({ label, color, maxWidth }: { label: string; color: string; maxWidth: number }) {
  const texture = useMemo(() => createMotionSpineTexture(label, color), [label, color]);
  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);
  if (!texture) return null;
  const planeHeight = Math.max(1.25, maxWidth * 1.05);
  const planeWidth = planeHeight * 0.25;
  return (
    <mesh position={[0, 0, 0.032]}>
      <planeGeometry args={[planeWidth, planeHeight]} />
      <meshBasicMaterial map={texture} transparent alphaTest={0.05} depthWrite={false} />
    </mesh>
  );
}

function createCoverTexture(bookId: string, baseColor: string, accentColor: string): THREE.CanvasTexture {

  if (typeof id === "string" && id.toLowerCase().includes("motion")) {
    const motionTex = createMotionEditorialCoverTexture();
    if (motionTex) return motionTex;
  }

  const canvas = document.createElement('canvas');
  const w = 720;
  const h = 1024;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, w, h);

    const spineGrad = ctx.createLinearGradient(0, 0, 44, 0);
    spineGrad.addColorStop(0, 'rgba(0,0,0,0.24)');
    spineGrad.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(0, 0, 44, h);

    ctx.save();

    if (bookId === 'book-motion') {
      drawMotionEditorialCover(ctx, w, h);
      ctx.restore();
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      loadUnboundedFont(Math.round(w * 0.092)).then(() => {
        const rCtx = canvas.getContext("2d");
        if (rCtx) {
          drawMotionEditorialCover(rCtx, w, h);
          tex.needsUpdate = true;
        }
      });
      return tex;
    } else if (bookId === 'book-brand') {
      // 책등과 동일한 톤다운된 코럴/테라코타 컬러 및 종이/패브릭 그레인 적용
      ctx.fillStyle = '#c94a38';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 14000; i++) {
        const gx = Math.random() * w;
        const gy = Math.random() * h;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,244,235,0.032)' : 'rgba(35,12,10,0.042)';
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }

      const spineShade = ctx.createLinearGradient(0, 0, 56, 0);
      spineShade.addColorStop(0, 'rgba(28, 10, 8, 0.24)');
      spineShade.addColorStop(1, 'rgba(28, 10, 8, 0)');
      ctx.fillStyle = spineShade;
      ctx.fillRect(0, 0, 56, h);

            ctx.save();
      ctx.beginPath();
      ctx.rect(54, h * 0.44, w - 108, h * 0.38);
      ctx.clip();

      ctx.fillStyle = 'rgba(154, 48, 35, 0.34)';
      for (let x = -200; x < w + 300; x += 54) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.44);
        ctx.lineTo(x + 24, h * 0.44);
        ctx.lineTo(x - 120, h * 0.85);
        ctx.lineTo(x - 144, h * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(247, 239, 229, 0.65)';
      ctx.fillRect(84, h * 0.44, w - 168, 2);

      ctx.fillStyle = '#f7efe5';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('CAMPAIGN SERIES · 02', 84, 108);
      ctx.fillText('BRAND / KEY VISUAL', w - 285, 108);
      ctx.font = '600 16px sans-serif';
      ctx.fillText('DIRECTION & SYSTEM', 84, h - 92);
    } else if (bookId === 'book-character') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.5;
      for (let x = 60; x < w; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 60);
        ctx.lineTo(x, h - 60);
        ctx.stroke();
      }
      for (let y = 60; y < h; y += 60) {
        ctx.beginPath();
        ctx.moveTo(60, y);
        ctx.lineTo(w - 60, y);
        ctx.stroke();
      }

      ctx.strokeStyle = '#A3E635';
      ctx.lineWidth = 3;
      ctx.strokeRect(110, 160, w - 220, 440);

      ctx.strokeStyle = 'rgba(163, 230, 53, 0.45)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 160);
      ctx.lineTo(w / 2, 600);
      ctx.moveTo(110, 340);
      ctx.lineTo(w - 110, 340);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(w / 2, 290, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(w / 2 - 85, 375, 170, 175, 50);
      ctx.fill();

      ctx.fillStyle = '#A3E635';
      ctx.font = '700 18px monospace';
      ctx.fillText('FIG. 03 — CHARACTER SHEET', 110, 138);
      ctx.fillText('SCALE 1:1', w - 210, 138);
    } else if (bookId === 'book-artwork') {
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 3;
      ctx.strokeRect(52, 52, w - 104, h - 104);
      ctx.lineWidth = 1;
      ctx.strokeRect(64, 64, w - 128, h - 128);

      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.58, 135, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = '#1A1A1A';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.58, 135, 0, Math.PI);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(w * 0.5 - 45, h * 0.58, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1A1A1A';
      ctx.font = '600 17px serif';
      ctx.fillText('EXHIBITION MONOGRAPH — NO. 04', 90, 108);
    } else if (bookId === 'book-side') {
      ctx.fillStyle = 'rgba(31, 41, 55, 0.22)';
      for (let x = 56; x <= w - 56; x += 32) {
        for (let y = 56; y <= h - 56; y += 32) {
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = '#1F2937';
      ctx.fillRect(56, 56, 210, 44);
      ctx.fillStyle = '#FAF3B6';
      ctx.font = '700 19px monospace';
      ctx.fillText('LAB NOTE #05', 74, 85);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.63);
      ctx.rotate(-0.06);
      ctx.strokeStyle = '#1F2937';
      ctx.lineWidth = 3;
      ctx.strokeRect(-190, -55, 380, 110);
      ctx.fillStyle = 'rgba(31, 41, 55, 0.08)';
      ctx.fillRect(-190, -55, 380, 110);
      ctx.fillStyle = '#1F2937';
      ctx.font = '700 20px monospace';
      ctx.fillText('PROTOTYPES & EXPERIMENTS', -158, 7);
      ctx.restore();
    }

    ctx.restore();
    addPaperGrain(ctx, w, h, 0.04);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}


const resolveBookFont = (book: any): string | undefined => {
  const id = String(book?.id || "").toLowerCase();
  const title = String(book?.title || book?.spineTitle || book?.coverTitle || "").toLowerCase();
  if (id.includes("motion") || title.includes("motion")) return undefined;
  if (id.includes("brand") || title.includes("brand")) return "/fonts/special-gothic.ttf";
  if (id.includes("character") || title.includes("character")) return "/fonts/chelsea-market.ttf";
  if (id.includes("artwork") || title.includes("artwork")) return "/fonts/caprasimo.ttf";
  if (id.includes("side") || title.includes("side project")) return "/fonts/redaction-50.ttf";
  return book?.fontUrl;
};












function drawMotionEditorialCover(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const titleFontSize = Math.round(width * 0.092);
  const lineStep = Math.round(titleFontSize * 1.02);
  const displayFont = `400 ${titleFontSize}px "Unbounded", sans-serif`;
  const subTitleFont = `300 ${Math.round(width * 0.034)}px "Plus Jakarta Sans", "Space Grotesk", "Noto Sans KR", sans-serif`;
  const smallMetaFont = `300 ${Math.round(width * 0.0235)}px "Plus Jakarta Sans", "Space Grotesk", sans-serif`;
  const koreanBottomFont = `400 ${Math.round(width * 0.031)}px "Noto Sans KR", "Plus Jakarta Sans", sans-serif`;

  // 라이트 그레이-화이트 포스터 베이스
  const bgGrad = ctx.createLinearGradient(0, 0, width * 0.85, height);
  bgGrad.addColorStop(0, "#f2f3f2");
  bgGrad.addColorStop(0.55, "#eef0ef");
  bgGrad.addColorStop(1, "#e7e8ee");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 미묘한 페이퍼 노이즈/도트 질감
  ctx.fillStyle = "rgba(120, 125, 135, 0.045)";
  for (let y = 4; y < height; y += 6) {
    for (let x = 4; x < width; x += 6) {
      if (((x * 17 + y * 31) % 7) === 0) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  // 네온 옐로우 대각선 글로우 & 스트로크
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(width * 0.12, height * 0.56);
  ctx.quadraticCurveTo(width * 0.62, height * 0.34, width * 1.04, height * 0.14);
  ctx.lineTo(width * 1.04, height * 0.33);
  ctx.quadraticCurveTo(width * 0.65, height * 0.48, width * 0.28, height * 0.54);
  ctx.closePath();
  const yellowGrad = ctx.createLinearGradient(width * 0.15, height * 0.55, width * 0.95, height * 0.18);
  yellowGrad.addColorStop(0, "rgba(238, 255, 0, 0.0)");
  yellowGrad.addColorStop(0.35, "rgba(238, 255, 0, 0.55)");
  yellowGrad.addColorStop(1, "rgba(238, 255, 0, 0.95)");
  ctx.fillStyle = yellowGrad;
  ctx.fill();
  ctx.restore();

  // 연보라/라벤더 대형 곡선 밴드
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-width * 0.08, height * 0.78);
  ctx.bezierCurveTo(width * 0.15, height * 0.52, width * 0.68, height * 0.44, width * 1.05, height * 0.37);
  ctx.lineTo(width * 1.05, height * 0.72);
  ctx.bezierCurveTo(width * 0.62, height * 0.65, width * 0.25, height * 0.72, -width * 0.08, height * 0.86);
  ctx.closePath();
  ctx.fillStyle = "rgba(186, 168, 240, 0.36)";
  ctx.fill();
  ctx.restore();

  // 진한 퍼플 곡선 오브젝트 + 미세 도트 패턴
  ctx.save();
  ctx.translate(width * 0.63, height * 0.64);
  ctx.rotate(-0.34);
  const purpleGrad = ctx.createLinearGradient(-width * 0.36, 0, width * 0.36, 0);
  purpleGrad.addColorStop(0, "rgba(122, 62, 232, 0.22)");
  purpleGrad.addColorStop(0.35, "rgba(112, 48, 228, 0.72)");
  purpleGrad.addColorStop(1, "rgba(96, 28, 218, 0.96)");
  ctx.fillStyle = purpleGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, width * 0.38, height * 0.072, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  for (let dx = -width * 0.34; dx < width * 0.34; dx += 5) {
    for (let dy = -height * 0.06; dy < height * 0.06; dy += 5) {
      if ((dx * dx) / ((width * 0.36) ** 2) + (dy * dy) / ((height * 0.065) ** 2) <= 1) {
        ctx.fillRect(dx, dy, 1.4, 1.4);
      }
    }
  }
  ctx.restore();

  // 하단 네온 옐로우 곡선 타원 (텍스트 없이 깔끔하게 유지)
  ctx.save();
  ctx.translate(width * 0.64, height * 0.78);
  ctx.rotate(-0.24);
  ctx.fillStyle = "#eaff00";
  ctx.beginPath();
  ctx.ellipse(0, 0, width * 0.36, height * 0.056, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 우측 하단 보라색 조각 & 연보라 면
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(width * 0.84, height * 0.85);
  ctx.lineTo(width * 1.02, height * 0.78);
  ctx.lineTo(width * 1.02, height * 0.87);
  ctx.closePath();
  ctx.fillStyle = "#6b25e0";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(width * 0.52, height);
  ctx.lineTo(width * 1.02, height * 0.84);
  ctx.lineTo(width * 1.02, height);
  ctx.closePath();
  ctx.fillStyle = "rgba(182, 164, 238, 0.42)";
  ctx.fill();
  ctx.restore();

  // 퍼플 아웃라인 타원/곡선들
  ctx.save();
  ctx.strokeStyle = "#7c3aed";
  ctx.lineWidth = Math.max(1.2, width * 0.0024);
  ctx.beginPath();
  ctx.ellipse(width * 0.78, height * 0.26, width * 0.34, height * 0.11, -0.45, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(width * 0.58, height * 0.76, width * 0.38, height * 0.085, -0.14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(width * 0.095, height * 0.52);
  ctx.lineTo(width * 1.0, height * 0.31);
  ctx.stroke();
  ctx.restore();

  // 세로 가이드 라인
  ctx.save();
  ctx.strokeStyle = "rgba(139, 92, 246, 0.35)";
  ctx.lineWidth = Math.max(1, width * 0.0018);
  ctx.beginPath();
  ctx.moveTo(width * 0.768, 0);
  ctx.lineTo(width * 0.768, height);
  ctx.stroke();
  ctx.restore();

  // 스퀘어 마커들
  const drawSq = (cx: number, cy: number, size: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
  };
  const sLg = Math.max(6, width * 0.017);
  const sMd = Math.max(4.5, width * 0.012);
  const sSm = Math.max(3, width * 0.008);

  drawSq(width * 0.955, height * 0.034, sLg * 0.85, "#eaff00");
  drawSq(width * 0.072, height * 0.385, sMd, "#eaff00");
  drawSq(width * 0.568, height * 0.272, sMd, "#eaff00");
  drawSq(width * 0.892, height * 0.392, sMd, "#7c3aed");
  drawSq(width * 0.095, height * 0.522, sLg, "#6d28d9");
  drawSq(width * 0.362, height * 0.514, sSm, "#eaff00");
  drawSq(width * 0.268, height * 0.544, sSm, "#eaff00");
  drawSq(width * 0.305, height * 0.568, sSm, "#eaff00");
  drawSq(width * 0.778, height * 0.692, sMd, "#eaff00");
  drawSq(width * 0.068, height * 0.848, sMd, "#eaff00");

  // 좌측 상단 메인 타이틀 (3줄 좌측 정렬: MOTION / GRAPHICS / DESIGN)
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#5f636a";
  ctx.font = displayFont;
  const topStartY = height * 0.025;
  ctx.fillText("MOTION", width * 0.06, topStartY);
  ctx.fillText("GRAPHICS", width * 0.06, topStartY + lineStep);
  ctx.fillText("DESIGN", width * 0.06, topStartY + lineStep * 2);

  // 3줄 타이틀 아래로 Form / Rhythm / Motion 배치
  const subY = topStartY + lineStep * 3 + Math.round(height * 0.018);
  ctx.fillStyle = "#5c6066";
  ctx.font = subTitleFont;
  ctx.fillText("Form / Rhythm / Motion", width * 0.062, subY);

  // 우측 상단 Visual Language in Motion (더 얇은 폰트 & 작은 사이즈)
  ctx.fillStyle = "#6a6e75";
  ctx.font = smallMetaFont;
  ctx.fillText("Visual Language", width * 0.784, height * 0.026);
  ctx.fillText("in Motion", width * 0.784, height * 0.048);

  // 좌측 하단 한글 3줄 (쉼표 제거: 모션 그래픽 / 2D&3D / 타이틀 시퀀스)
  const krStep = Math.round(height * 0.029);
  const krStartY = height * 0.868;
  ctx.fillStyle = "#4b4f56";
  ctx.font = koreanBottomFont;
  ctx.fillText("모션 그래픽", width * 0.06, krStartY);
  ctx.fillText("2D&3D", width * 0.06, krStartY + krStep);
  ctx.fillText("타이틀 시퀀스", width * 0.06, krStartY + krStep * 2);

  ctx.strokeStyle = "rgba(110, 114, 122, 0.45)";
  ctx.beginPath();
  ctx.moveTo(width * 0.06, krStartY + krStep * 3 + Math.round(height * 0.006));
  ctx.lineTo(width * 0.165, krStartY + krStep * 3 + Math.round(height * 0.006));
  ctx.stroke();

  ctx.restore();
}

function createMotionEditorialCoverTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 1024;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  drawMotionEditorialCover(ctx, c.width, c.height);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  if (document.fonts) {
    const redrawWithUnbounded = async () => {
      const titlePx = Math.round(c.width * 0.092);
      try {
        const cssUrl = "https://fonts.googleapis.com/css2?family=Unbounded:wght@400;500&display=swap";
        const cssRes = await fetch(cssUrl);
        if (!cssRes.ok) throw new Error("CSS fetch failed: " + cssRes.status);
        const cssText = await cssRes.text();
        const faceBlocks = [...cssText.matchAll(/@font-face\s*\{([^}]+)\}/g)];
        let added = 0;
        for (const match of faceBlocks) {
          const block = match[1];
          const urlMatch = block.match(/url\(([^)]+)\)/);
          const weightMatch = block.match(/font-weight:\s*([^;]+)/);
          if (urlMatch) {
            const cleanUrl = urlMatch[1].trim().replace(/^["']|["']$/g, "");
            const weight = weightMatch ? weightMatch[1].trim() : "400";
            const fontFace = new FontFace("Unbounded", `url(${cleanUrl})`, { weight });
            const loadedFace = await fontFace.load();
            document.fonts.add(loadedFace);
            added++;
          }
        }
        await document.fonts.load(`400 ${titlePx}px "Unbounded"`);
        await document.fonts.ready;
        console.log("[Unbounded] loaded faces:", added, "status:", [...document.fonts].filter(f => f.family.includes("Unbounded")).map(f => f.status));
      } catch (err) {
        console.warn("[Unbounded] fallback draw due to:", err);
      }

      const rCtx = c.getContext("2d");
      if (rCtx) {
        rCtx.setTransform(1, 0, 0, 1, 0, 0);
        rCtx.clearRect(0, 0, c.width, c.height);
        drawMotionEditorialCover(rCtx, c.width, c.height);
        tex.needsUpdate = true;
      }
    };

    redrawWithUnbounded();
  }

  return tex;
}

export default function BookMesh3D({ book, index, totalBooks }: BookMesh3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const openTimerRef = useRef<number | null>(null);
  const [isLocalHover, setIsLocalHover] = useState(false);

  const hoveredIndex = usePortfolioStore((state) => state.hoveredBookIndex);
  const setHoveredBookIndex = usePortfolioStore((state) => state.setHoveredBookIndex);
  const openBook = usePortfolioStore((state) => state.openBook);
  const selectedBookId = usePortfolioStore((state) => state.selectedBookId);

  const isHovered = hoveredIndex === index;
  const hasAnyHover = hoveredIndex !== null;

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (selectedBookId === null && openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, [selectedBookId]);

  const baseSpacing = 0.55;
  const centerOffset = ((totalBooks - 1) * baseSpacing) / 2;
  const baseX =
    index * baseSpacing -
    centerOffset +
    (book.id === 'book-brand' ? 0.08 : 0) +
    (index === 4 ? 0.24 : 0);

  let targetX = baseX;
  if (hasAnyHover && hoveredIndex !== null && !isHovered) {
    const spreadAmount = 1.55;
    if (index < hoveredIndex) {
      targetX = baseX - spreadAmount;
    } else if (index > hoveredIndex) {
      targetX = baseX + spreadAmount;
    }
  }

  const bookHeight = book.height || 3.7;
  const bookThickness = book.thickness || 0.55;
  const bookWidth = 2.7;
  const baseY = bookHeight / 2;
  const restingTiltZ = book.tiltAngle || 0;

  const isBrandBook = Boolean(book.id && book.id.includes("brand"));

  const isSideProjectBook =
    String(book?.id || "").toLowerCase().includes("side") ||
    String(book?.title || "").toLowerCase().includes("side project") ||
    String(book?.category || "").toLowerCase().includes("side");

  const sideProjectWrapTex = React.useMemo(() => {
    if (!isSideProjectBook || typeof window === "undefined") return null;
    const loader = new THREE.TextureLoader();
    const tex = loader.load("/covers/" + encodeURIComponent("05_Side Project.jpg"));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [isSideProjectBook]);

  const sideProjectFrontTex = React.useMemo(() => {
    if (!sideProjectWrapTex) return null;
    const frontTex = sideProjectWrapTex.clone();
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.wrapS = THREE.ClampToEdgeWrapping;
    frontTex.wrapT = THREE.ClampToEdgeWrapping;
    // 전개도 우측 앞면 구역(약 54%~100%) 크롭
    frontTex.repeat.set(0.46, 1);
    frontTex.offset.set(0.54, 0);
    frontTex.needsUpdate = true;
    return frontTex;
  }, [sideProjectWrapTex]);

  const sideProjectBackTex = React.useMemo(() => {
    if (!sideProjectWrapTex) return null;
    const backTex = sideProjectWrapTex.clone();
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.wrapS = THREE.ClampToEdgeWrapping;
    backTex.wrapT = THREE.ClampToEdgeWrapping;
    backTex.repeat.set(0.46, 1);
    backTex.offset.set(0.0, 0);
    backTex.needsUpdate = true;
    return backTex;
  }, [sideProjectWrapTex]);

  const sideProjectSpineTex = React.useMemo(() => {
    if (!sideProjectWrapTex) return null;
    const spineTex = sideProjectWrapTex.clone();
    spineTex.colorSpace = THREE.SRGBColorSpace;
    spineTex.wrapS = THREE.ClampToEdgeWrapping;
    spineTex.wrapT = THREE.ClampToEdgeWrapping;
    spineTex.repeat.set(0.08, 1);
    spineTex.offset.set(0.46, 0);
    spineTex.needsUpdate = true;
    return spineTex;
  }, [sideProjectWrapTex]);



  const spineBulge = Math.min(0.085, bookThickness * 0.14);
  const spineGeometry = useMemo(
    () =>
      createConvexSpineGeometry(
        bookThickness,
        bookHeight,
        spineBulge
      ),
    [bookThickness, bookHeight, spineBulge, isBrandBook]
  );
const pagesTexture = useMemo(() => createPagesTexture(), []);
  const effectiveBookColor = book.id && book.id.includes("brand") ? "#c94a38" : book.color;
  const spineEditorialTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const tex = createEditorialPaperTexture(effectiveBookColor);
    if (tex && tex.image && book.id && book.id.includes("brand")) {
      const ctx = tex.image.getContext("2d");
      if (ctx) {
        tex.needsUpdate = true;
      }
    }
    return tex;
  }, [effectiveBookColor, book.id]);
  // BRAND_REFERENCE_SPINE_APPLIED

  useEffect(() => {
    return () => {
      spineEditorialTex?.dispose();
    };
  }, [spineEditorialTex]);
  const shadowTexture = useMemo(() => createContactShadowTexture(), []);
  const coverTexture = useMemo(
    () => createCoverTexture(book.id, book.color, book.accentColor),
    [book.id, book.color, book.accentColor]
  );

  const coverBoardThickness = 0.024;
  const bodyDepth = bookWidth - spineBulge * 0.5;

  const coverGeometry = useMemo(
    () =>
      createRoundedCoverGeometry(
        bodyDepth + (isBrandBook ? spineBulge * 0.35 : -0.02),
        bookHeight - 0.02,
        isBrandBook ? 0.052 : 0.01
      ),
    [bodyDepth, bookHeight, isBrandBook]
  );

  const frontCoverBoardGeometry = useMemo(
    () =>
      isBrandBook
        ? createRoundedCoverBoardGeometry(
              bodyDepth + spineBulge * 0.32,
              bookHeight - 0.015,
              coverBoardThickness,
              0.052
            )
        : null,
    [isBrandBook, bodyDepth, bookHeight, coverBoardThickness]
  );
  const bodyCenterZ = -spineBulge * 0.25;
  const spineBaseZ = bodyCenterZ + bodyDepth / 2 - 0.002;
  const brandSpineCenterZ = spineBaseZ - spineBulge * 0.24;
  const spineLabelZ = isBrandBook ? brandSpineCenterZ + spineBulge + 0.002 : spineBaseZ + spineBulge + 0.024;

  const innerPageThickness = Math.max(0.05, bookThickness - coverBoardThickness * 1.8);
  const innerPageHeight = Math.max(0.4, bookHeight - coverBoardThickness * 1.8);
  const innerPageWidth = Math.max(0.4, bodyDepth - coverBoardThickness * 1.2);
  const backCoverBoardGeometry = useMemo(() => {
    if (!isBrandBook) return null;
    return createRoundedCoverBoardGeometry(
      bodyDepth + spineBulge * 0.32,
      bookHeight - 0.015,
      coverBoardThickness,
      0.052
    );
  }, [isBrandBook, bodyDepth, bookHeight, coverBoardThickness, spineBulge]);



  const springProps = useSpring({
    position: [
      targetX,
      isHovered ? baseY + 0.22 : baseY,
      isHovered ? 2.0 : 0,
    ] as [number, number, number],
    rotation: [
      0,
      isHovered ? -Math.PI / 2 : 0,
      isHovered ? 0 : restingTiltZ,
    ] as [number, number, number],
    scale: isHovered ? 1.08 : 1,
    config: {
      mass: 1.2,
      tension: 150,
      friction: 22,
      duration: 600,
    },
  });

  const handlePointerOver = (e: { stopPropagation: () => void; pointerType?: string }) => {
    e.stopPropagation();
    if (e.pointerType === 'touch') return;
    setIsLocalHover(true);
    setHoveredBookIndex(index);
    document.body.style.cursor = 'pointer';
  };

  const handlePointerOut = (e: { stopPropagation: () => void; pointerType?: string }) => {
    e.stopPropagation();
    if (e.pointerType === 'touch') return;
    setIsLocalHover(false);
    if (hoveredIndex === index) {
      setHoveredBookIndex(null);
    }
    document.body.style.cursor = 'auto';
  };

  const handleClick = (e: { stopPropagation: () => void; pointerType?: string }) => {
    e.stopPropagation();
    document.body.style.cursor = 'auto';

    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }

    const isMobileViewport =
      e.pointerType === 'touch' ||
      (typeof window !== 'undefined' && window.innerWidth < 768);

    if (isMobileViewport) {
      // 1단계: PC 호버와 동일한 펼쳐짐/회전 모션을 먼저 실행
      setHoveredBookIndex(index);
      // 2단계: 책이 스르륵 회전하며 보이는 모션이 진행된 뒤 포트폴리오 팝업 오픈
      openTimerRef.current = window.setTimeout(() => {
        openBook(book.id);
        openTimerRef.current = null;
      }, 650);
      return;
    }

    openBook(book.id);
  };

  const isCharacterBook = book.id === 'book-character';
  const spineFontSize = book.fontStyle === 'serif' ? 0.25 : 0.18;
  const spineTextY = isCharacterBook ? -bookHeight / 2 + 1.15 : 0;
  const spineMaxWidth = isCharacterBook ? bookHeight * 0.55 : bookHeight - 0.7;

  const coverTitleY =
    book.id === 'book-brand'
      ? 0.85
      : book.id === 'book-artwork'
        ? 0.88
        : book.id === 'book-side'
          ? 0.62
          : book.id === 'book-character'
            ? -0.92
            : 0.42;

  const coverSubtitleY =
    book.id === 'book-brand'
      ? 0.42
      : book.id === 'book-artwork'
        ? 0.46
        : book.id === 'book-side'
          ? 0.18
          : book.id === 'book-character'
            ? -1.28
            : -0.98;

  return (
    <group>
      <mesh
        position={[targetX, 0.004, 0.15]}
        rotation={[-Math.PI / 2, 0, restingTiltZ]}
      >
        <planeGeometry args={[bookThickness * 2.8, bookWidth * 1.35]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={0.72}
          depthWrite={false}
        />
      </mesh>

      <animated.group
        ref={groupRef}
        position={springProps.position}
        rotation={springProps.rotation}
        scale={springProps.scale}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <mesh
          position={[
            bookThickness / 2 - coverBoardThickness / 2,
            0,
            bodyCenterZ + (isBrandBook ? spineBulge * 0.14 : 0)
          ]}
          castShadow
          receiveShadow
        >
          {isBrandBook && frontCoverBoardGeometry ? (
            <group rotation={[0, Math.PI / 2, 0]}>
              <primitive object={frontCoverBoardGeometry} attach="geometry" />
              <meshStandardMaterial map={sideProjectBackTex || undefined} color={sideProjectWrapTex ? "#ffffff" : effectiveBookColor}
                roughness={0.56}
                metalness={0.04}
              />
            </group>
          ) : (
            <>
              <boxGeometry args={[coverBoardThickness, bookHeight, bodyDepth]} />
              <meshStandardMaterial map={sideProjectBackTex || undefined} color={sideProjectWrapTex ? "#ffffff" : effectiveBookColor}
                roughness={0.56}
                metalness={0.04}
              />
            </>
          )}
          <meshStandardMaterial map={sideProjectBackTex || undefined} color={sideProjectWrapTex ? "#ffffff" : effectiveBookColor}
            roughness={0.56}
            metalness={0.04}
          />
        </mesh>

        <mesh
          position={[-bookThickness / 2 + coverBoardThickness / 2, 0, bodyCenterZ]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[coverBoardThickness, bookHeight, bodyDepth]} />
          <meshStandardMaterial map={sideProjectBackTex || undefined} color={sideProjectWrapTex ? "#ffffff" : effectiveBookColor}
            roughness={0.56}
            metalness={0.04}
          />
        </mesh>

        {book.id === "book-motion" ? (
          <RoundedMotionSpineMesh
            thickness={bookThickness}
            height={bookHeight}
            color={effectiveBookColor}
            bulge={Math.max(0.085, spineBulge * 1.85)}
            zPosition={spineBaseZ}
          />
        ) : (
          <mesh
            geometry={spineGeometry}
            position={[isBrandBook ? -0.012 : 0, 0, isBrandBook ? spineBaseZ - spineBulge * 0.24 : spineBaseZ]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color={sideProjectWrapTex || spineEditorialTex ? "#ffffff" : effectiveBookColor}
              map={sideProjectSpineTex || spineEditorialTex || undefined}
              roughness={0.78}
              metalness={0.02}
            />
          </mesh>
        )}

        <mesh
          position={[bookThickness / 2 + 0.004, 0, bodyCenterZ]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <primitive object={coverGeometry} attach="geometry" />
          <meshStandardMaterial
            map={sideProjectFrontTex || coverTexture}
            roughness={0.55}
            metalness={0.04}
          />
        </mesh>

        {!isBrandBook && (
          <mesh
          position={[-0.008, 0.004, bodyCenterZ - 0.015]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[innerPageThickness, innerPageHeight, innerPageWidth]} />
          <meshStandardMaterial
            map={pagesTexture}
            roughness={0.9}
            metalness={0.0}
          />
        </mesh>
        )}

        <group position={[0, 0, spineLabelZ]}>
          {book.id === "book-motion" ? (
              <MotionSpineLabelMesh
                label="MOTION GRAPHICS"
                color={book.accentColor}
                maxWidth={spineMaxWidth}
              />
            ) : (
              <Text
                position={[0, spineTextY, 0.006]}
                rotation={[0, 0, Math.PI / 2]}
                font={resolveBookFont(book)}
                fontSize={spineFontSize}
                maxWidth={spineMaxWidth}
                color={book.accentColor}
                anchorX="center"
                anchorY="middle"
              >
                {book.spineTitle}
              </Text>
            )}
        </group>

        <group position={[bookThickness / 2 + 0.012, 0, bodyCenterZ]} rotation={[0, Math.PI / 2, 0]}>
          <Text
            position={[0, coverTitleY, 0.006]}
            font={resolveBookFont(book)}
            fontSize={book.fontStyle === 'serif' ? 0.28 : 0.23}
            maxWidth={bodyDepth * 0.8}
            color={book.accentColor}
            anchorX="center"
            anchorY="middle"
            textAlign="center"
          >
            {(book.id === "book-motion" ? "" : book.coverTitle)}
          </Text>

          <Text
            position={[0, coverSubtitleY, 0.006]}
            font="/fonts/asta-sans.ttf"
            fontSize={0.072}
            maxWidth={bodyDepth * 0.76}
            color={book.accentColor}
            anchorX="center"
            anchorY="middle"
            textAlign="center"
          >
            {(book.id === "book-motion" ? "" : book.coverSubtitle)}
          </Text>
        </group>
      </animated.group>
    </group>
  );
}
