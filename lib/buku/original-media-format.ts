import type { MimeOriginal } from "./original-media-policy";
type Box = { type:string; data:number; end:number };
function boxes(b: Buffer, start:number, end:number): Box[] | null {
  const out:Box[]=[]; let p=start;
  while(p<end) {
    if(end-p<8 || out.length>4096)return null;
    let n=b.readUInt32BE(p),header=8;
    const type=b.toString("latin1",p+4,p+8);
    if(n===1){
      if(end-p<16)return null;const a=b.readBigUInt64BE(p+8);if(a>BigInt(end-p))return null;
      n=Number(a);header=16;
    }else if(n===0)n=end-p;
    if(n<header||n>end-p)return null;
    out.push({type,data:p+header,end:p+n});p+=n;
  }
  return out;
}
function mp4(b: Buffer, video:boolean) {
  const top=boxes(b,0,b.length);
  if(!top||top[0]?.type!=="ftyp"||!top.some(x=>x.type==="mdat"&&x.end>x.data))return false;
  const moov=top.filter(x=>x.type==="moov");
  if(moov.length!==1)return false;
  const children=boxes(b,moov[0].data,moov[0].end);if(!children)return false;
  const tracks=children.filter(x=>x.type==="trak");if(!tracks.length||tracks.length>32)return false;
  const kinds:string[]=[];
  for(const track of tracks){
    const a=boxes(b,track.data,track.end),mdia=a?.find(x=>x.type==="mdia");
    const c=mdia&&boxes(b,mdia.data,mdia.end),hdlr=c&&c.find(x=>x.type==="hdlr");
    if(!hdlr||hdlr.end-hdlr.data<12)return false;
    kinds.push(b.toString("latin1",hdlr.data+8,hdlr.data+12));
  }
  return video?kinds.includes("vide"):kinds.includes("soun")&&!kinds.includes("vide");
}
function wav(b:Buffer){
  if(b.length<44||b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WAVE"||b.readUInt32LE(4)+8!==b.length)return false;
  let p=12,fmt=false,data=false;
  while(p+8<=b.length){
    const tag=b.toString("ascii",p,p+4),n=b.readUInt32LE(p+4),start=p+8;
    if(n>b.length-start)return false;
    if(tag==="fmt "&&n>=16){
      const format=b.readUInt16LE(start),channels=b.readUInt16LE(start+2),rate=b.readUInt32LE(start+4),bits=b.readUInt16LE(start+14);
      fmt=format===1&&(channels===1||channels===2)&&rate>=8000&&rate<=96000&&[8,16,24,32].includes(bits);
    }
    if(tag==="data"&&n>0)data=true;
    p=start+n+(n%2);if(p>b.length)return false;
  }
  return p===b.length&&fmt&&data;
}
function mp3Frame(b:Buffer,p:number){
  if(p+4>b.length)return null;
  const h=b.readUInt32BE(p);
  if((h>>>21)!==0x7ff)return null;
  const version=(h>>>19)&3,layer=(h>>>17)&3,bitrate=(h>>>12)&15,sample=(h>>>10)&3,pad=(h>>>9)&1;
  if(version===1||layer!==1||bitrate===0||bitrate===15||sample===3)return null;
  const rates=version===3?[44100,48000,32000]:version===2?[22050,24000,16000]:[11025,12000,8000];
  const kbps=(version===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bitrate];
  return {n:Math.floor((version===3?144000:72000)*kbps/rates[sample])+pad,version,sample};
}
function mp3(b:Buffer){
  let p=0;
  if(b.length>10&&b.toString("ascii",0,3)==="ID3"){
    const ss=Array.from(b.subarray(6,10));if(ss.some(x=>x>127))return false;
    p=10+ss.reduce((n,x)=>n*128+x,0)+((b[5]&16)?10:0);
  }
  const a=mp3Frame(b,p),d=a&&mp3Frame(b,p+a.n);
  return Boolean(a&&d&&a.version===d.version&&a.sample===d.sample&&p+a.n+d.n<=b.length);
}
// Structural sniff only. Independent reviewer must actually play the complete recording/clip.
export function mediaFormatMatches(bytes: Buffer,mime:MimeOriginal) {
  try{
    if(mime==="video/mp4")return mp4(bytes,true);
    if(mime==="audio/mp4")return mp4(bytes,false);
    if(mime==="audio/wav")return wav(bytes);
    return mime==="audio/mpeg"&&mp3(bytes);
  }catch{return false;}
}
