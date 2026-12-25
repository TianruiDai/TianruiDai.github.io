import type { Clip, Pair } from "./model";

// Review prompts refer to visible play, not player intent or verbatim commentary.
function vod(player: string, id: string, time: string, label: Pair, note: Pair): Clip {
  const [m,s] = time.split(":").map(Number);
  return { player, label, time, note, url: "https://www.bilibili.com/video/"+id+"/?t="+(60*m+s) };
}

export const footage: Record<string, Clip[]> = {
  ana: [
    { player:"mL7", url:"https://www.youtube.com/watch?v=h4liCHYydBI&t=430s", time:"07:10",
      label:["纳米激素的跟进信号","Timing Nano Boost"],
      note:["先认出队友开大的动作，再检查你的视线。激素给早了，对方会不会还没进场？","Look for the ally’s ultimate animation, then check your sightline. Would an earlier Nano expire before they engage?"] },
    { player:"Paz", url:"https://www.youtube.com/watch?v=x-6vKeISoHs&t=233s", time:"03:53",
      label:["睡中之后的标记","Ping after Sleep Dart"],
      note:["麻醉镖命中后，试着先标记睡着的敌人。谁离你最近，谁能安全帮你处理？","Ping the sleeping enemy first. Who is close enough to help without giving up cover?"] },
  ],
  kiriko: [
    { player:"mL7", url:"https://www.youtube.com/watch?v=_nbGxR0NCCc&t=95s", time:"01:35",
      label:["女王身后的输出间隙","A gap between heals"],
      note:["先给渣客女王送符，再穿插一两发苦无。看哪一刻该收回掩体，准备下一轮治疗。","Send Ofuda to Queen, then weave in one or two kunai. Find the moment to tuck back into cover for the next heal."] },
    { player:"bozo", url:"https://www.youtube.com/watch?v=UiVsEfMN-FM&t=982s", time:"16:22",
      label:["交铃以后还能不能压","Pressure after Suzu"],
      note:["在铃出手前暂停，看对手是否还有下一轮控制。如果过早用掉净化，接下来你能站在哪里？","Pause before Suzu and check the enemy’s remaining control abilities. Where can you stand if you spend cleanse early?"] },
  ],
  sombra: [
    { player:"KarQ", url:"https://www.youtube.com/watch?v=kbYMI4opl4w&t=253s", time:"04:13",
      label:["赛博空间的覆盖范围","Cyberspace coverage"],
      note:["看技能区域与敌人前压路线在哪里重叠。把范围往前挪一步，对手还能在里面停留多久？","Trace the field against the enemy’s route. How much time would they spend inside if you cast one step farther forward?"] },
  ],
  lifeweaver: [
    { player:"Spilo", url:"https://www.youtube.com/watch?v=HHAqXNNQQIo&t=158s", time:"02:38",
      label:["前压前先看花台","Position around Petal"],
      note:["暂停检查花瓣平台能否使用。没有平台时，你站的位置还能退回墙后吗？","Freeze the frame and check Petal Platform. If it is down, can you still retreat behind cover?"] },
  ],
  winston: [
    vod("Junbin", "BV1qYnS6xEXg", "00:19", ["苏拉瓦萨 · 开点前先探门", "Suravasa · Scout the doorway"],
      ["点还没开，背包和罩子都在。先在门框后暂停，找一个不交技能也能打到人的角度。","The point is locked and both cooldowns are ready. Pause by the doorframe and find an angle to deal damage without spending either."]),
    vod("Junbin", "BV13txS6tEjV", "10:03", ["埃斯佩兰萨 · 起跳前看队友", "Esperança · Look back before diving"],
      ["安娜发出 91% 的激素进度。倒数期间看街口和右侧，判断谁能立刻接上伤害，谁还差一个转角。","Ana reports Nano at 91%. During the countdown, check the street and right flank. Who can follow now and who still needs to round a corner?"]),
    vod("Junbin", "BV13txS6tEjV", "18:20", ["国王大道 · 从侧角回点", "King’s Row · Rotate back to point"],
      ["从红巴士上方的白墙看到 A 点雕像，先画一条撤回路线，再确认沿途哪里能重新接到治疗。","Trace a route from the white wall above the bus to the statue on A. Mark where support sightlines reopen."]),
    vod("Donghak", "BV1vq4p68E9L", "10:07", ["新渣客城 · 借柱子等冷却", "New Junk City · Use the pillar"],
      ["转点途中暂停看弹药、跳跃和屏障。用柱子挡住来火，在下一点解锁前补弹，等两项资源接续。","Read ammo, Jump Pack and Barrier on the rotation. Use the pillar for a reload and compare the cooldowns with the next unlock."]),
    vod("Guxue", "BV1xapm6KEez", "09:13", ["伊利奥斯 · 击杀之后谁占点", "Ilios · Convert the pick"],
      ["击杀出现时先看控制权。找出最近能进圈的人，再决定自己应该去占点，还是拦住返场路线。","Check point ownership when the pick lands. Find the nearest teammate who can capture before choosing to step in or zone the return path."]),
    vod("Guxue", "BV1xapm6KEez", "10:40", ["伊利奥斯 · 加时不断点", "Ilios · Sustain overtime"],
      ["敌方 99%，自己又被限制技能。看脚下的占领边界，判断追出圈之前是否已有队友接触目标。","The enemy is at 99% and abilities are locked. Check the capture boundary. Is another teammate touching before you chase?"]),
  ],
};
