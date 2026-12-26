import RoomLab from "../physim/room/editor";
import "../physim/room/room.css";

const title="DuckWalk · Tianrui Dai";
const description="画隔墙、移动门、搭楼梯，再从 MicroDuck 的第一视角看它穿过房间、绕开家具、走上平台。";
export const metadata={title,description,openGraph:{title,description},alternates:{canonical:"https://tianruidai.github.io/duckwalk/"}};
export default function Page(){return <RoomLab/>;}
