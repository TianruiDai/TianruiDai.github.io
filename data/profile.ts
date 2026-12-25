export type Language = "zh" | "en";

type Entry = {
  period: string;
  title: string;
  institution: string;
  note: string;
};

type Biography = {
  role: string;
  origin: string;
  jobs: string;
  research: string;
  career: Entry[];
  education: Entry[];
};

export const profile = {
  name: "Tianrui Dai",
  nameZh: "戴天瑞",
  email: "matrix98@mail.ustc.edu.cn",
  photo: "/tianrui.webp",
  copyrightYear: 2026,
};

export const biographies: Record<Language, Biography> = {
  zh: {
    role: "中山大学数学学院（珠海）博士后研究员",
    origin: "1998 年出生，来自安徽合肥。",
    jobs: "我正在寻找具身智能、仿真数据合成、高性能计算方向的岗位。",
    research:
      "我的研究涵盖多体仿真、高性能数值算法与计算、图谱理论、反问题成像、图像处理、图像算法和扩散模型。",
    career: [
      {
        period: "2025–至今",
        title: "博士后研究员",
        institution: "中山大学数学学院（珠海）",
        note: "研究反问题成像的理论、建模与数值方法，以及基于深度学习的医学影像处理。",
      },
      {
        period: "2026–至今",
        title: "高性能数学库兼职专家顾问",
        institution: "粤港澳大湾区国家技术创新中心",
        note: "面向工业仿真中的大规模稀疏矩阵求解，开发高性能算子，推进人工智能优化方案落地。",
      },
      {
        period: "2024–2025",
        title: "博士后研究员",
        institution: "佛罗伦萨大学",
        note: "与 Elisa Francini 和 Sergio Vessella 教授合作，研究分片 Carleman 估计、多边形夹杂的电阻抗成像理论与 Lipschitz 稳定性。",
      },
    ],
    education: [
      {
        period: "2021–2024",
        title: "应用数学博士",
        institution: "Université Paris Cité · Laboratoire Jacques-Louis Lions",
        note: "导师为 Yves Capdeboscq 教授。",
      },
      {
        period: "2019–2020",
        title: "应用数学硕士",
        institution: "巴黎九大 · Université Paris Dauphine–PSL",
        note: "导师为 Yves Capdeboscq 教授。",
      },
      {
        period: "2015–2019",
        title: "数学与应用数学学士",
        institution: "中国科学技术大学少年班学院",
        note: "导师为麻希南教授。",
      },
    ],
  },
  en: {
    role: "Postdoctoral Researcher, School of Mathematics (Zhuhai), Sun Yat-sen University",
    origin: "Born in 1998, I’m from Hefei, Anhui, China.",
    jobs: "I’m looking for roles in embodied AI, simulation-based synthetic data generation, and high-performance computing.",
    research:
      "My research spans multibody simulation, high-performance numerical algorithms and computing, spectral graph theory, inverse imaging, image processing, imaging algorithms, and diffusion models.",
    career: [
      {
        period: "2025–Present",
        title: "Postdoctoral Researcher",
        institution: "Sun Yat-sen University · School of Mathematics (Zhuhai)",
        note: "I study the theory, modeling, and numerical methods of inverse imaging, and develop deep learning methods for medical image processing.",
      },
      {
        period: "2026–Present",
        title: "Part-time Consultant, High-Performance Math Libraries",
        institution: "Greater Bay Area National Center of Technology Innovation",
        note: "I develop compute kernels and apply AI to accelerate large sparse linear solvers for industrial simulations.",
      },
      {
        period: "2024–2025",
        title: "Postdoctoral Researcher",
        institution: "Università di Firenze",
        note: "I worked with Elisa Francini and Sergio Vessella on piecewise Carleman estimates, electrical impedance tomography with polygonal inclusions, and Lipschitz stability.",
      },
    ],
    education: [
      {
        period: "2021–2024",
        title: "PhD in Applied Mathematics",
        institution: "Université Paris Cité · Laboratoire Jacques-Louis Lions",
        note: "Advised by Prof. Yves Capdeboscq.",
      },
      {
        period: "2019–2020",
        title: "Master’s in Applied Mathematics",
        institution: "Université Paris Dauphine–PSL",
        note: "Advised by Prof. Yves Capdeboscq.",
      },
      {
        period: "2015–2019",
        title: "BSc in Mathematics and Applied Mathematics",
        institution: "University of Science and Technology of China · School of the Gifted Young",
        note: "Advised by Prof. Xinan Ma.",
      },
    ],
  },
};
