"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/Language";
import { Icon, SectionTitle } from "./Instruments";
import "@/css/wireframe-ball.css";

type Vec3 = [number, number, number];
type Skill = {
  zh: [label: string, detail: string];
  en: [label: string, detail: string];
  labelAt: [number, number];
  related: number[];
};

// Clockwise around the rim. The controls stay still as the mesh turns.
const skills: Skill[] = [
  {
    zh: ["具身智能", "机械臂模仿学习与触觉反馈"],
    en: ["Embodied AI", "Robot imitation learning and tactile feedback"],
    labelAt: [240, 20], related: [1, 2, 3, 12],
  },
  {
    zh: ["世界模型", "从观测与动作预测环境变化"],
    en: ["World models", "Predicting how actions change a scene"],
    labelAt: [321, 40], related: [0, 2, 6, 12],
  },
  {
    zh: ["多模态", "融合视觉、语言和动作信息"],
    en: ["Multimodal", "Combining vision, language and actions"],
    labelAt: [357, 88], related: [0, 1, 5],
  },
  {
    zh: ["PyTorch", "模型训练与异构设备推理"],
    en: ["PyTorch", "Training and inference on accelerators"],
    labelAt: [376, 144], related: [4, 5, 6, 11],
  },
  {
    zh: ["Python", "数值计算与仿真数据处理"],
    en: ["Python", "Numerical computing and simulation data"],
    labelAt: [371, 207], related: [3, 10, 12],
  },
  {
    zh: ["深度学习", "医学图像配准与目标检测"],
    en: ["Deep learning", "Medical image registration and detection"],
    labelAt: [337, 263], related: [2, 3, 6, 7],
  },
  {
    zh: ["扩散模型", "用物理约束引导图像重建"],
    en: ["Diffusion", "Physics-guided image reconstruction"],
    labelAt: [288, 305], related: [1, 3, 5, 7],
  },
  {
    zh: ["反问题", "从边界观测重建内部结构"],
    en: ["Inverse problems", "Imaging from boundary measurements"],
    labelAt: [192, 305], related: [5, 6, 9],
  },
  {
    zh: ["图谱理论", "图拉普拉斯与稀疏预条件技术"],
    en: ["Graph spectra", "Graph Laplacians and preconditioning"],
    labelAt: [150, 263], related: [7, 9, 11],
  },
  {
    zh: ["PDE", "椭圆方程与热方程的反演"],
    en: ["PDEs", "Elliptic and parabolic inverse problems"],
    labelAt: [109, 207], related: [7, 8, 12],
  },
  {
    zh: ["全栈开发", "交互式科学可视化与工具开发"],
    en: ["Full stack", "Interactive tools for scientific visualization"],
    labelAt: [104, 144], related: [4, 11, 12],
  },
  {
    zh: ["高性能计算", "稀疏求解器与并行数值算法"],
    en: ["HPC", "Sparse solvers and parallel algorithms"],
    labelAt: [123, 88], related: [3, 8, 9, 12],
  },
  {
    zh: ["仿真", "多体动力学、接触计算与数据合成"],
    en: ["Simulation", "Multibody contact and synthetic data"],
    labelAt: [159, 40], related: [0, 1, 9, 11],
  },
];

const cx = 240, cy = 167, radius = 93, rim = 112;
const nodes = skills.map((_, i) => {
  const a = 2 * Math.PI * i / skills.length;
  return {
    x: +(cx + rim * Math.sin(a)).toFixed(2),
    y: +(cy - rim * Math.cos(a)).toFixed(2),
  };
});

// Subdivide an icosahedron once, with midpoints projected back to the sphere.
function geodesicMesh() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const vertices: Vec3[] = [];
  function vertex(x: number, y: number, z: number) {
    const norm = Math.hypot(x, y, z);
    return vertices.push([x / norm, y / norm, z / norm]) - 1;
  }
  for (const a of [-1, 1]) {
    for (const b of [-phi, phi]) {
      vertex(0, a, b);
      vertex(a, b, 0);
      vertex(b, 0, a);
    }
  }
  const edges: [number, number][] = [];
  const mid = new Map<number, number>();
  for (let i = 0; i < 12; i++) {
    const [x, y, z] = vertices[i];
    for (let j = i + 1; j < 12; j++) {
      const [u, v, w] = vertices[j];
      if (x * u + y * v + z * w <= 0) continue;
      const m = vertex(x + u, y + v, z + w);
      mid.set(i * 12 + j, m);
      edges.push([i, m], [m, j]);
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      for (let k = j + 1; k < 12; k++) {
        const a = mid.get(i * 12 + j);
        const b = mid.get(i * 12 + k);
        const c = mid.get(j * 12 + k);
        if (a !== undefined && b !== undefined && c !== undefined) {
          edges.push([a, b], [b, c], [c, a]);
        }
      }
    }
  }
  return { vertices, edges };
}

const mesh = geodesicMesh();

function project(yaw: number, pitch: number) {
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosX = Math.cos(pitch), sinX = Math.sin(pitch);
  const points = mesh.vertices.map(([x, y, z]) => {
    const depth = x * sinY + z * cosY;
    return {
      xy: `${(cx + (x * cosY - z * sinY) * radius).toFixed(1)} ${(cy + (y * cosX - depth * sinX) * radius).toFixed(1)}`,
      front: y * sinX + depth * cosX > 0,
    };
  });
  let front = "", back = "", dots = "";
  for (const [i, j] of mesh.edges) {
    const a = points[i], b = points[j];
    const line = `M${a.xy}L${b.xy}`;
    if (a.front && b.front) front += line;
    else back += line;
  }
  for (const p of points) {
    if (p.front) dots += `M${p.xy}h.01`;
  }
  return { front, back, dots };
}

const initial = { yaw: 0.38, pitch: -0.3 };
const still = project(initial.yaw, initial.pitch);

function Globe() {
  const scene = useRef<SVGGElement>(null);
  const orientation = useRef({ ...initial });
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  function paint() {
    if (!scene.current) return;
    const { yaw, pitch } = orientation.current;
    const paths = project(yaw, pitch);
    const [back, front, dots] = scene.current.children;
    back.setAttribute("d", paths.back);
    front.setAttribute("d", paths.front);
    dots.setAttribute("d", paths.dots);
  }

  useEffect(() => {
    const element = scene.current;
    if (!element) return;
    let frame = 0;
    let last = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;

    function animate(now: number) {
      if (now - last >= 32) {
        const speed = reduced.matches ? 0.00004 : 0.00016;
        orientation.current.yaw += Math.min(60, now - last) * speed;
        paint();
        last = now;
      }
      frame = requestAnimationFrame(animate);
    }
    function update() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) {
        frame = requestAnimationFrame(animate);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return (
    <>
      <g ref={scene} fill="none" stroke="currentColor">
        <path d={still.back} strokeOpacity=".25" strokeWidth=".65" />
        <path d={still.front} strokeOpacity=".8" strokeWidth=".9" />
        <path d={still.dots} strokeLinecap="round" strokeWidth="3.2" />
      </g>
      <circle
        className="mesh-drag"
        cx={cx} cy={cy} r={rim}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const prev = drag.current;
          if (!prev || prev.id !== e.pointerId) return;
          orientation.current.yaw += (e.clientX - prev.x) * 0.014;
          orientation.current.pitch -= (e.clientY - prev.y) * 0.014;
          prev.x = e.clientX;
          prev.y = e.clientY;
          paint();
        }}
        onLostPointerCapture={() => { drag.current = null; }}
      />
    </>
  );
}

export default function WireframeBall() {
  const { language } = useLanguage();
  const zh = language === "zh";
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const active = preview ?? selected;
  const source = nodes[active];
  const [name, detail] = skills[active][language];

  return (
    <section id="skills" aria-labelledby="skill-title">
      <figure className="skill-map wrap" aria-label={zh ? "交互式技术栈" : "Interactive skill map"}>
        <div className="skill-diagram">
          <svg viewBox="0 0 480 340" className="skill-network" aria-hidden="true">
            <g className="sphere-base">
              <circle cx={cx} cy={cy} r={radius} />
              <circle cx={cx} cy={cy} r={radius + 9} fill="none" stroke="currentColor" strokeDasharray="1 4" />
              <circle cx={cx} cy={cy} r={rim} fill="none" stroke="currentColor" strokeWidth=".7" opacity=".55"/>
            </g>
            <Globe />
            <g className="skill-links">
              {skills[active].related.map((i) => (
                <path
                  key={i}
                  d={`M${source.x} ${source.y} Q${cx} ${cy} ${nodes[i].x} ${nodes[i].y}`}
                />
              ))}
            </g>
            {nodes.map(({ x, y }, i) => {
              const [lx, ly] = skills[i].labelAt;
              const related = skills[active].related.includes(i);
              const dx = i === 0 ? 0 : i <= 6 ? -8 : 8;
              return (
                <g key={i} className={i === active ? "node is-active" : related ? "node is-related" : "node"}>
                  <path d={`M${x} ${y} L${lx + dx} ${ly + (i === 0 ? 16 : 0)}`} />
                  {i === active && <circle cx={x} cy={y} r="11" opacity=".33" stroke="none" />}
                  <circle cx={x} cy={y} r={i === active ? 5.6 : 3.6} />
                </g>
              );
            })}
          </svg>
          {skills.map(({ labelAt: [x, y], ...skill }, i) => (
            <button
              key={skill.en[0]}
              type="button"
              className={`skill-name ${i === 0 ? "top" : i <= 6 ? "right" : "left"}`}
              style={{ left: `${x / 4.8}%`, top: `${y / 3.4}%` }}
              aria-pressed={i === selected}
              data-active={i === active}
              data-related={skills[active].related.includes(i)}
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setPreview(i); }}
              onPointerLeave={() => setPreview(null)}
              onFocus={() => setPreview(i)}
              onBlur={() => setPreview(null)}
              onClick={() => { setSelected(i); setPreview(null); }}
            >
              {skill[language][0]}
            </button>
          ))}
        </div>
        <figcaption>
          <SectionTitle id="skill-title" en="Tech stack" cn="技术栈" zh={zh}/>
          <div className="skill-reading" aria-live="polite" aria-atomic="true">
            <div className="skill-index">
              {String(active + 1).padStart(2, "0")} <span>/ {skills.length}</span>
            </div>
            <strong>{name}</strong>
            <span>{detail}</span>
          </div>
          <p className="skill-hint">
            <Icon name="drag" />{zh ? "拖动球体旋转，点击标签查看关联技术" : "Drag to rotate. Select a skill to see connections."}
          </p>
        </figcaption>
      </figure>
    </section>
  );
}
