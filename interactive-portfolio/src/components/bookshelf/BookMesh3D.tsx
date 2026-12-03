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

    const pts: Array<{ x: number; z: number; arc: number }> = [];
    let totalArc = 0;
    let prevX = 0;
    let prevZ = 0;
    for (let ix = 0; ix <= segX; ix++) {
      const rawU = ix / segX;
      const nx = rawU * 2 - 1;
      const x = nx * halfT;
      const dome = Math.cos(nx * (Math.PI / 2));
      const hingePinch = Math.pow(Math.abs(nx), 4) * (curveDepth * 0.25);
      const z = Math.pow(dome, 0.85) * curveDepth - hingePinch;
      if (ix > 0) {
        totalArc += Math.hypot(x - prevX, z - prevZ);
      }
      pts.push({ x, z, arc: totalArc });
      prevX = x;
      prevZ = z;
    }
    const safeArc = Math.max(1e-6, totalArc);
    for (let ix = 0; ix <= segX; ix++) {
      const pt = pts[ix];
      const u = pt.arc / safeArc;
      positions.push(pt.x, y, pt.z);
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

function drawMotionSpineOnCanvas(_canvas: HTMLCanvasElement, _label: string, _color: string) {}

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
  map,
  useTextureColor = false,
}: {
  thickness: number;
  height: number;
  color: string;
  bulge: number;
  zPosition: number;
  map?: THREE.Texture | null;
  useTextureColor?: boolean;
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
    extrude.computeBoundingBox();
    const uvAttr = extrude.getAttribute("uv");
    const posAttr = extrude.getAttribute("position");
    const bb = extrude.boundingBox;
    if (uvAttr && posAttr && bb) {
      const spanX = Math.max(1e-6, bb.max.x - bb.min.x);
      const spanY = Math.max(1e-6, bb.max.y - bb.min.y);
      const spanZ = Math.max(1e-6, bb.max.z - bb.min.z);
      for (let i = 0; i < uvAttr.count; i++) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        const u = Math.min(1, Math.max(0, (px - bb.min.x) / spanX));
        const v = Math.min(1, Math.max(0, spanZ > spanX ? (pz - bb.min.z) / spanZ : (py - bb.min.y) / spanY));
        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;
    }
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
        map={map || paperTex || null}
        color="#ffffff"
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












function drawMotionEditorialCover(_ctx: CanvasRenderingContext2D, _width: number, _height: number) {}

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
    0 +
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

  const usePrefixCovers = () => {
    const [prefixMap, setPrefixMap] = React.useState<Record<string, string>>({});
    React.useEffect(() => {
      let active = true;
      fetch("/api/covers", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : { covers: {} }))
        .then((data) => {
          if (active && data && data.covers) {
            setPrefixMap(data.covers);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []);
    return prefixMap;
  };
  const prefixCovers = usePrefixCovers();
  const resolveCoverUrl = (prefix: "01" | "02" | "03" | "04" | "05", fallbackFile: string) =>
    prefixCovers[prefix] || ("/covers/" + encodeURIComponent(fallbackFile));

  const isBrandBook = Boolean(book.id && book.id.includes("brand"));

  const isSideProjectBook =
    String(book?.id || "").toLowerCase().includes("side") ||
    String(book?.title || "").toLowerCase().includes("side project") ||
    String(book?.category || "").toLowerCase().includes("side");
  const isMotionBook = book.id === "book-motion" || String(book.category || "").toLowerCase().includes("motion");
  const isCharacterBook = book.id === "book-character" || String(book.category || "").toLowerCase().includes("character");
  const isArtworkBook = book.id === "book-artwork" || String(book.category || "").toLowerCase().includes("artwork");

  const extraBookSpec = isBrandBook
    ? { file: "02_Brand&Campaign.png", width: 3108, backW: 1423, spineW: 261, frontW: 1424 }
    : isCharacterBook
      ? { file: "03_Character.png", width: 3028, backW: 1400, spineW: 228, frontW: 1400 }
      : isArtworkBook
        ? { file: "04_Artwork.png", width: 3645, backW: 1603, spineW: 439, frontW: 1603 }
        : null;

  const extraWrapTex = React.useMemo(() => {
    if (!extraBookSpec || typeof window === "undefined") return null;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(resolveCoverUrl(isBrandBook ? "02" : isCharacterBook ? "03" : "04", extraBookSpec.file));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [extraBookSpec?.file, prefixCovers]);

  const extraBackTex = React.useMemo(() => {
    if (!extraWrapTex || !extraBookSpec) return null;
    const t = extraWrapTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(extraBookSpec.backW / extraBookSpec.width, 1);
    t.offset.set(0, 0);
    t.needsUpdate = true;
    return t;
  }, [extraWrapTex, extraBookSpec]);

  const extraSpineTex = React.useMemo(() => {
    if (!extraWrapTex || !extraBookSpec) return null;
    const t = extraWrapTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(extraBookSpec.spineW / extraBookSpec.width, 1);
    t.offset.set(extraBookSpec.backW / extraBookSpec.width, 0);
    t.needsUpdate = true;
    return t;
  }, [extraWrapTex, extraBookSpec]);

  const extraFrontTex = React.useMemo(() => {
    if (!extraWrapTex || !extraBookSpec) return null;
    const t = extraWrapTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    const frontStart = extraBookSpec.backW + extraBookSpec.spineW;
    t.repeat.set(extraBookSpec.frontW / extraBookSpec.width, 1);
    t.offset.set(frontStart / extraBookSpec.width, 0);
    t.needsUpdate = true;
    return t;
  }, [extraWrapTex, extraBookSpec]);

  const motionWrapTex = React.useMemo(() => {
    if (!isMotionBook) return null;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(resolveCoverUrl("01", "01_Motion Graphics.png"));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }, [isMotionBook, prefixCovers]);

  const motionBackTex = React.useMemo(() => {
    if (!motionWrapTex) return null;
    const t = motionWrapTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1495 / 3388, 1);
    t.offset.set(0, 0);
    t.needsUpdate = true;
    return t;
  }, [motionWrapTex]);

  const motionSpineTex = React.useMemo(() => {
    if (!motionWrapTex) return null;
    const t = motionWrapTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(399 / 3388, 1);
    t.offset.set(1495 / 3388, 0);
    t.needsUpdate = true;
    return t;
  }, [motionWrapTex]);

  const motionFrontTex = React.useMemo(() => {
    if (!motionWrapTex) return null;
    const t = motionWrapTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1494 / 3388, 1);
    t.offset.set((1495 + 399) / 3388, 0);
    t.needsUpdate = true;
    return t;
  }, [motionWrapTex]);



  
  const sideProjectWrapTex = React.useMemo(() => {
    if (!isSideProjectBook || typeof window === "undefined") return null;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(resolveCoverUrl("05", "05_Side Project.png"));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [isSideProjectBook, prefixCovers]);

  const sideProjectFrontTex = React.useMemo(() => {
    if (!sideProjectWrapTex) return null;
    const frontTex = sideProjectWrapTex.clone();
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.wrapS = THREE.ClampToEdgeWrapping;
    frontTex.wrapT = THREE.ClampToEdgeWrapping;
    frontTex.repeat.set(1536 / 3231, 1);
    frontTex.offset.set((1536 + 159) / 3231, 0);
    frontTex.needsUpdate = true;
    return frontTex;
  }, [sideProjectWrapTex]);

  const sideProjectBackTex = React.useMemo(() => {
    if (!sideProjectWrapTex) return null;
    const backTex = sideProjectWrapTex.clone();
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.wrapS = THREE.ClampToEdgeWrapping;
    backTex.wrapT = THREE.ClampToEdgeWrapping;
    backTex.repeat.set(1536 / 3231, 1);
    backTex.offset.set(0, 0);
    backTex.needsUpdate = true;
    return backTex;
  }, [sideProjectWrapTex]);

  const sideProjectSpineTex = React.useMemo(() => {
    if (!sideProjectWrapTex) return null;
    const spineTex = sideProjectWrapTex.clone();
    spineTex.colorSpace = THREE.SRGBColorSpace;
    spineTex.wrapS = THREE.ClampToEdgeWrapping;
    spineTex.wrapT = THREE.ClampToEdgeWrapping;
    spineTex.repeat.set(159 / 3231, 1);
    spineTex.offset.set(1536 / 3231, 0);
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
  const effectiveBookColor = "#d8d8d8";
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
        bodyDepth - 0.02,
        bookHeight - 0.02,
        0.01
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
            bodyCenterZ
          ]}
          castShadow
          receiveShadow
        >
          {false && frontCoverBoardGeometry ? (
            <group rotation={[0, Math.PI / 2, 0]}>
              <primitive object={frontCoverBoardGeometry} attach="geometry" />
              <meshStandardMaterial map={motionBackTex || sideProjectBackTex || extraBackTex || undefined} color="#ffffff"
                roughness={0.56}
                metalness={0.04}
              />
            </group>
          ) : (
            <>
              <boxGeometry args={[coverBoardThickness, bookHeight, bodyDepth]} />
              <meshStandardMaterial map={motionBackTex || sideProjectBackTex || extraBackTex || undefined} color="#ffffff"
                roughness={0.56}
                metalness={0.04}
              />
            </>
          )}
          <meshStandardMaterial map={motionBackTex || sideProjectBackTex || extraBackTex || undefined} color="#ffffff"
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
          <meshStandardMaterial map={motionBackTex || sideProjectBackTex || extraBackTex || undefined} color="#ffffff"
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
            map={motionSpineTex}
            useTextureColor={Boolean(motionSpineTex)}
          />
        ) : (
          <mesh
            geometry={spineGeometry}
            position={[0, 0, spineBaseZ]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color="#ffffff"
              map={motionSpineTex || sideProjectSpineTex || extraSpineTex || undefined}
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
            map={motionFrontTex || sideProjectFrontTex || extraFrontTex || null}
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
              null
            ) : (
              null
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
