import assert from "node:assert/strict"
import test from "node:test"
import {juniorTeacherGroupWhere,juniorTeacherGroupIsOwned,juniorTeacherLessonWhere} from "../lib/arena-junior/teacher-home"
test("Junior teacher visibility restricted to own active current-year PAUD-SD groups",()=>{
 assert.deepEqual(juniorTeacherGroupWhere("teacher-a","2026/2027"),{teacherId:"teacher-a",isActive:true,tahunAjaran:"2026/2027",grade:{in:["TK","I","II","III","IV","V","VI"]}})
 const groups=[{id:"owned",name:"Fixture class"}]
 assert.equal(juniorTeacherGroupIsOwned(groups,"other"),null)
 assert.equal(juniorTeacherGroupIsOwned(groups,""),null)
 assert.equal(juniorTeacherGroupIsOwned(groups)?.id,"owned")
 assert.deepEqual(juniorTeacherLessonWhere("teacher-a","owned","2026/2027"),{teacherId:"teacher-a",groupId:"owned",group:juniorTeacherGroupWhere("teacher-a","2026/2027")})
})
