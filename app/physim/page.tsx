import RoomLab from "./room/editor";
import "./room/room.css";

const title="MicroDuck · PhySim · Tianrui Dai";
const description="布置房间、摆放家具并设置起点和终点，用 MuJoCo 模拟 MicroDuck 双足行走和物体接触。";
export const metadata={title,description,openGraph:{title,description}};
export default function Page(){return <RoomLab/>;}
