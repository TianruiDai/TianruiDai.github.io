export const metadata={title:"DuckWalk",robots:{index:false},alternates:{canonical:"https://tianruidai.github.io/duckwalk/"}};

// Keep bookmarked URLs usable on the static host without loading a second editor.
export default function LegacyLink(){
  return <main><meta httpEquiv="refresh" content="0; url=/duckwalk/"/><a href="/duckwalk/">DuckWalk</a></main>;
}
