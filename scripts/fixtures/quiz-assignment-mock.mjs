let S;let fault=[];let retryCount=0;let chain=Promise.resolve();
const clone=x=>structuredClone(x);
const copy=(obj,select)=>!obj?null:select?Object.fromEntries(Object.keys(select).filter(k=>select[k]).map(k=>[k,obj[k]])):clone(obj);
export function reset(){retryCount=0;fault=[];chain=Promise.resolve();S={auth:"student",consent:{status:"GRANTED",verifiedUntil:new Date(Date.now()+3600000)},membership:true,group:{id:"g1",name:"Kelas Uji",teacherId:"t1",isActive:true},assignment:{id:"a1",quizId:"z1",groupId:"g1",isPublished:true,dueDate:new Date(Date.now()+3600000),notes:null},quiz:{id:"z1",title:"Kuis rekaan",description:null,type:"LATIHAN",timeLimit:null,maxAttempts:1,showResults:true,showCorrectAnswer:true,passingScore:70},questions:[{id:"q1",quizId:"z1",sourceType:"SOAL",sourceId:"bank",points:2,orderIndex:0,customText:null,customType:null,customOptions:null,customAnswer:null},{id:"q2",quizId:"z1",sourceType:"CUSTOM",sourceId:"",points:3,orderIndex:1,customText:"Kustom",customType:"PILIHAN_GANDA",customOptions:[{text:"B",isCorrect:true,answerKey:"0"},"C"],customAnswer:"0",customExplanation:"raw secret"}],soals:[{id:"bank",kodeSoal:"FAKE-1",source:"AI",type:"PILIHAN_GANDA",text:"Q test",options:["A","B"],correctAnswer:"0",explanation:"secret",difficulty:"EASY"}],submissions:[],answers:[],evidence:[],nilai:[],kategori:[],achievements:0,failEvidence:false,failNilai:false}}
reset();
export const state=()=>S;
export const retries=()=>retryCount;
export const injectRetry=(...codes)=>fault.push(...codes);
export const NextResponse={json:(obj,init)=>new Response(JSON.stringify(obj),{status:init?.status??200,headers:{"content-type":"application/json"}})};
export const NextRequest=Request;
export const sessionAuthId=async()=>S.auth;
export const createClient=async()=>({auth:{getUser:async()=>({data:{user:S.auth?{id:S.auth}:null}})}});
export const requiresStudentVerification=role=>role==="MURID";
export const isTeacherOrStudent=user=>["GURU","ADMIN"].includes(user?.role)||user?.isFounder===true;
export const isMasterBankDeliverable=s=>s.source!=="MASTER_BANK";
export const toDeliverySoal=s=>s;
export const LEARNING_EVIDENCE_VERSION="1.0";
export const trackAchievement=async()=>{S.achievements++};
export default {};
const users={student:{id:"u1",role:"MURID",isFounder:false},other:{id:"u2",role:"MURID",isFounder:false},teacher:{id:"t1",role:"GURU",isFounder:false},teacher2:{id:"t2",role:"GURU",isFounder:false}};
const assignment=()=>({...S.assignment,group:clone(S.group),quiz:{...S.quiz,questions:clone(S.questions)}});
const whereSub=(row,w)=> (!w.id||row.id===w.id)&&(!w.assignmentId||row.assignmentId===w.assignmentId)&&(!w.userId||row.userId===w.userId)&&(!w.status||(typeof w.status==="string"?row.status===w.status:w.status.in.includes(row.status)));
const whereAnswer=(row,w)=> (!w.submissionId||row.submissionId===w.submissionId)&&(!w.quizQuestionId||(typeof w.quizQuestionId==="string"?row.quizQuestionId===w.quizQuestionId:w.quizQuestionId.in.includes(row.quizQuestionId)));
const includeSub=(row,include)=>row?{...clone(row),...(include?.answers?{answers:S.answers.filter(a=>a.submissionId===row.id).map(clone)}:{}),...(include?.assignment?{assignment:assignment()}: {})}:null;
const API={
 user:{findUnique:async({where})=>clone(users[where.supabaseId]||null)},
 studentGuardianConsent:{findUnique:async()=>clone(S.consent)},
 quizAssignment:{findUnique:async({where})=>where.id===S.assignment.id?assignment():null},
 groupMember:{findMany:async({where})=>S.membership&&where.userId==="u1"&&where.groupId==="g1"?[{id:"membership"}]:[],findUnique:async({where})=>S.membership&&where.groupId_userId.userId==="u1"&&where.groupId_userId.groupId==="g1"?{id:"membership"}:null},
 soal:{findMany:async({where})=>S.soals.filter(s=>where.id.in.includes(s.id)).map(clone)},
 quizSubmission:{
  count:async({where})=>S.submissions.filter(r=>whereSub(r,where)).length,
  findFirst:async({where,orderBy,select,include})=>{let l=S.submissions.filter(r=>whereSub(r,where));if(orderBy?.attemptNumber==="desc")l.sort((a,b)=>b.attemptNumber-a.attemptNumber);return includeSub(l[0],include)},
  findUnique:async({where,include})=>includeSub(S.submissions.find(r=>r.id===where.id),include),
  create:async({data})=>{if(S.submissions.some(r=>r.assignmentId===data.assignmentId&&r.userId===data.userId&&r.attemptNumber===data.attemptNumber))throw Object.assign(new Error("unique"),{code:"P2002"});const row={id:"s"+(S.submissions.length+1),submittedAt:null,gradedAt:null,score:null,pointsEarned:null,pointsTotal:null,correctCount:0,wrongCount:0,skippedCount:0,timeSpent:null,...clone(data)};S.submissions.push(row);return clone(row)},
  update:async({where,data})=>{const r=S.submissions.find(r=>r.id===where.id);if(!r)throw new Error("missing submission");Object.assign(r,clone(data));return clone(r)},
 },
 quizAnswer:{
  findMany:async({where,select,take})=>S.answers.filter(a=>whereAnswer(a,where)).slice(0,take??Infinity).map(a=>copy(a,select)),
  create:async({data})=>{const r={id:"ans"+(S.answers.length+1),isCorrect:null,pointsEarned:0,manuallyGraded:false,timeSpent:null,teacherComment:null,...clone(data)};S.answers.push(r);return clone(r)},
  update:async({where,data})=>{const r=S.answers.find(a=>a.id===where.id);if(!r)throw new Error("missing answer");Object.assign(r,clone(data));return clone(r)},
 },
 questionMetadata:{findMany:async()=>[{questionId:"FAKE-1",skill:"READING",difficulty:"EASY"}]},
 learningEvidence:{
  deleteMany:async({where})=>{S.evidence=S.evidence.filter(e=>!(e.userId===where.userId&&e.activityId===where.activityId&&(typeof where.source==="string"?e.source===where.source:where.source.in.includes(e.source))));return {count:0}},
  createMany:async({data})=>{if(S.failEvidence)throw new Error("simulated evidence failure");S.evidence.push(...clone(data));return {count:data.length}},
 },
 nilaiKategori:{
  findFirst:async({where})=>clone(S.kategori.find(x=>x.groupId===where.groupId&&x.nama===where.nama)||null),
  create:async({data})=>{const x={id:"kategori"+(S.kategori.length+1),...data};S.kategori.push(x);return clone(x)},
 },
 nilai:{
  findMany:async({where,select})=>S.nilai.filter(x=>x.userId===where.userId&&x.groupId===where.groupId&&x.sumberId===where.sumberId&&where.sumberType.in.includes(x.sumberType)).map(x=>copy(x,select)),
  findFirst:async({where})=>clone(S.nilai.find(x=>x.userId===where.userId&&x.kategoriId===where.kategoriId&&x.sumberType===where.sumberType&&x.sumberId===where.sumberId)||null),
  create:async({data})=>{if(S.failNilai)throw new Error("simulated grade projection failure");const r={id:"n"+(S.nilai.length+1),...clone(data)};S.nilai.push(r);return clone(r)},
  update:async({where,data})=>{if(S.failNilai)throw new Error("simulated grade projection failure");const r=S.nilai.find(x=>x.id===where.id);Object.assign(r,data);return clone(r)},
 }
};
export const db={...API,$transaction:(work,options)=>{
 if(options?.isolationLevel!=="Serializable")throw new Error("expected serializable");
 const p=chain.then(async()=>{if(fault.length){retryCount++;throw Object.assign(new Error("simulated serialization conflict"),{code:fault.shift()})}
 const before=clone(S);try{return await work(API)}catch(e){S=before;throw e}});
 chain=p.catch(()=>{});return p;
}};
