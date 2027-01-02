import type { Prisma } from "@prisma/client"
import { currentJuniorSchoolYear } from "./domain"

const SD_GRADES=["TK","I","II","III","IV","V","VI"] as const
/** Never accept a teacher ID from query params or client storage. */
export function juniorTeacherGroupWhere(teacherId:string,year=currentJuniorSchoolYear()):Prisma.GroupWhereInput {
 return {teacherId,isActive:true,tahunAjaran:year,grade:{in:[...SD_GRADES]}}
}
export function juniorTeacherGroupIsOwned<T extends {id:string}>(groups:readonly T[],requestedId?:string):T|null {
 if(requestedId!==undefined)return groups.find(g=>g.id===requestedId)??null
 return groups[0]??null
}
export function juniorTeacherLessonWhere(teacherId:string,groupId:string,year=currentJuniorSchoolYear()):Prisma.PenugasanWhereInput {
 return {teacherId,groupId,group:juniorTeacherGroupWhere(teacherId,year)}
}
