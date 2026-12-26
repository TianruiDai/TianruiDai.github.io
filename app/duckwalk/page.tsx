import RoomLab from "../physim/room/editor";
import "../physim/room/room.css";

const title="DuckWalk · Tianrui Dai";
const description="设计户型，布置家具。用 MicroDuck 的第一视角体验步行、避障与碰撞。";
export const metadata={title,description,openGraph:{title,description},alternates:{canonical:"https://tianruidai.github.io/duckwalk/"}};
export default function Page(){return <RoomLab/>;}
