import {ImageResponse} from "next/og";
export const dynamic = "force-static";
export function GET(){
  return new ImageResponse(
    <div style={{display:"flex",width:"100%",height:"100%",background:"linear-gradient(115deg,#111b2c,#27244d)",color:"white",padding:68,alignItems:"center"}}>
      <div style={{display:"flex",flexDirection:"column",width:555}}>
        <div style={{display:"flex",alignItems:"center",fontWeight:700,fontSize:44,letterSpacing:-2}}>
          <svg width="62" height="62" viewBox="0 0 96 96"><rect width="96" height="96" rx="26" fill="#735bfe"/><path d="M23 36L73 21M23 54L64 42M23 72L53 63" stroke="white" strokeWidth="9" strokeLinecap="round"/></svg>
          <span style={{marginLeft:16}}>documind</span><span style={{color:"#b1a2ff"}}>.</span>
        </div>
        <div style={{display:"flex",fontWeight:700,fontSize:76,lineHeight:1.06,letterSpacing:-3,marginTop:60}}>Ask your documents.</div>
        <div style={{display:"flex",fontSize:32,color:"#cfcef8",marginTop:28}}>Check the source of every answer.</div>
      </div>
      <div style={{display:"flex",flexDirection:"column",background:"#fff",borderRadius:28,color:"#171f35",padding:34,width:510,fontSize:29}}>
        <div style={{display:"flex",fontSize:23,color:"#5841d0",fontWeight:700}}>Employee handbook.pdf</div>
        <div style={{display:"flex",marginTop:32,background:"#eeeaff",borderRadius:16,padding:21}}>How much paid leave do I get?</div>
        <div style={{display:"flex",marginTop:28,lineHeight:1.35}}>Full-time employees receive 25 paid vacation days per year.</div>
        <div style={{display:"flex",fontSize:22,marginTop:26,color:"#5841d0"}}>[1] Annual leave · Page 1</div>
      </div>
    </div>,{width:1200,height:630});
}
