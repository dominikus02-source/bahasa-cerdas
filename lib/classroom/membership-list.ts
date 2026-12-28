// Client-safe result decoder. Retain only the five fields needed by the cards;
// nested member IDs/names are never retained in this component state.
export interface MembershipSummary {
  id:string; role:string; joinedAt:string;
  group:{id:string;name:string;grade:string};
}
type MembershipListResult =
  | { ok: true; memberships: MembershipSummary[] }
  | { ok: false; error: string };
const unavailable = "Belum dapat memuat kelas. Coba lagi.";
function card(raw:unknown):MembershipSummary|null {
  if(!raw||typeof raw!=="object")return null;
  const m=raw as Record<string,unknown>;
  const g=m.group as Record<string,unknown>|null;
  if(typeof m.id!=="string"||!m.id || typeof m.role!=="string" ||
     typeof m.joinedAt!=="string"||!Number.isFinite(Date.parse(m.joinedAt)) ||
     !g||typeof g!=="object"||typeof g.id!=="string"||!g.id||
     typeof g.name!=="string"||typeof g.grade!=="string")return null;
  return {id:m.id,role:m.role,joinedAt:m.joinedAt,group:{id:g.id,name:g.name,grade:g.grade}};
}
export async function loadClassMemberships(fetcher: typeof fetch = fetch): Promise<MembershipListResult> {
  try {
    const response = await fetcher("/api/group/memberships", { cache: "no-store" });
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== "object") return { ok: false, error: unavailable };
    const data = payload as Record<string, unknown>;
    if (!response.ok) {
      if (response.status === 403 && data.code === "STUDENT_CONSENT_REQUIRED" &&
          typeof data.error === "string" && data.error.trim()) {
        return { ok: false, error: data.error };
      }
      return { ok: false, error: unavailable };
    }
    if(!Array.isArray(data.memberships))return {ok:false,error:unavailable};
    const memberships:MembershipSummary[]=[];
    for(const raw of data.memberships){const row=card(raw);if(!row)return {ok:false,error:unavailable};memberships.push(row);}
    return {ok:true,memberships};
  } catch {
    return { ok: false, error: unavailable };
  }
}
