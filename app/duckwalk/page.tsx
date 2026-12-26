import RoomLab from "../physim/room/editor";
import "../physim/room/room.css";

const title="DuckWalk · Tianrui Dai";
const description="MicroDuck 室内行走仿真。";
export const metadata={title,description,openGraph:{title,description},alternates:{canonical:"https://tianruidai.github.io/duckwalk/"}};
export default function Page(){return <RoomLab/>;}
