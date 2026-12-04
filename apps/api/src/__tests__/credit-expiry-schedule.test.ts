import {beforeEach,expect,it,vi} from "vitest";
const queue=vi.hoisted(()=>({add:vi.fn(),getRepeatableJobs:vi.fn(),removeRepeatableByKey:vi.fn()}));
vi.mock("../db.js",()=>({prisma:{}}));vi.mock("../lib/queue.js",()=>({createQueue:()=>queue}));
import {scheduleCreditExpiry} from "../lib/credit-setup.js";
beforeEach(()=>{vi.clearAllMocks();queue.getRepeatableJobs.mockResolvedValue([]);});
it("schedules the daily expiry/offboarding run at 02:00 Vietnam time",async()=>{
 await scheduleCreditExpiry();expect(queue.add).toHaveBeenCalledWith("daily-expire-and-warn",{},expect.objectContaining({repeat:{pattern:"0 2 * * *",tz:"Asia/Ho_Chi_Minh"}}));
});
it("removes only legacy UTC copies and leaves Vietnam/unrelated schedules in place",async()=>{
 queue.getRepeatableJobs.mockResolvedValue([{key:"old",name:"daily-expire-and-warn",pattern:"0 2 * * *",tz:null},{key:"explicit-utc",name:"daily-expire-and-warn",pattern:"0 2 * * *",tz:"UTC"},{key:"vn",name:"daily-expire-and-warn",pattern:"0 2 * * *",tz:"Asia/Ho_Chi_Minh"},{key:"other",name:"another-job",pattern:"0 2 * * *",tz:null}]);
 await scheduleCreditExpiry();expect(queue.removeRepeatableByKey.mock.calls).toEqual([["old"],["explicit-utc"]]);
 expect(queue.add).toHaveBeenCalledWith("daily-expire-and-warn",{timezoneMigration:true},expect.objectContaining({jobId:"credit-expiry-vietnam-timezone-catchup"}));
});
