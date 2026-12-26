export type RentangMedia = { start:number;end:number;partial:boolean };
export function rentangMedia(range:string|null,size:number):RentangMedia|null{
  if(!Number.isSafeInteger(size)||size<=0)return null;
  if(!range)return {start:0,end:size-1,partial:false};
  const m=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if(!m||(!m[1]&&!m[2]))return null;
  let start:number,end:number;
  if(!m[1]){
    const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return null;
    start=Math.max(0,size-suffix);end=size-1;
  } else {
    start=Number(m[1]);end=m[2]?Number(m[2]):size-1;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return null;
    end=Math.min(end,size-1);
  }
  return {start,end,partial:true};
}
