import Studio from "./studio";
import "./physim.css";

const title = "PhySim · Tianrui Dai";
const description = "物理场景构建。配置刚体与柔性体，在三维视图中预览碰撞、堆叠和形变。";
export const metadata = { title, description, openGraph: { title, description } };

export default function Page() {
  return <Studio />;
}
