// @vitest-environment jsdom
import {afterEach,expect,it,vi} from "vitest";
import {rewardImageFileToDataUrl} from "../reward-image";
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
it("rejects unsupported formats and oversized files before decoding",async()=>{
 await expect(rewardImageFileToDataUrl(new File(["<svg/>"],"photo.svg",{type:"image/svg+xml"}))).rejects.toThrow("Choose a PNG");
 await expect(rewardImageFileToDataUrl(new File([new Uint8Array(5*1024*1024+1)],"photo.png",{type:"image/png"}))).rejects.toThrow("5 MB");
});
it("decodes and resizes a photo before saving a bounded image",async()=>{
 class Photo {naturalWidth=1920;naturalHeight=1080;onload:(()=>void)|null=null;set src(_value:string){queueMicrotask(()=>this.onload?.());}}
 vi.stubGlobal("Image",Photo);const drawImage=vi.fn();
 vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({drawImage} as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,"toDataURL").mockReturnValue("data:image/webp;base64,YQ==");
 await expect(rewardImageFileToDataUrl(new File(["photo"],"photo.jpg",{type:"image/jpeg"}))).resolves.toBe("data:image/webp;base64,YQ==");
 expect(drawImage).toHaveBeenCalledWith(expect.any(Photo),0,0,960,540);
});
it("rejects an image that cannot be encoded within the request size limit",async()=>{
 class Photo {naturalWidth=960;naturalHeight=960;onload:(()=>void)|null=null;set src(_value:string){queueMicrotask(()=>this.onload?.());}}
 vi.stubGlobal("Image",Photo);
 vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({drawImage:vi.fn()} as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,"toDataURL").mockReturnValue("data:image/webp;base64,"+"A".repeat(700000));
 await expect(rewardImageFileToDataUrl(new File(["photo"],"photo.png",{type:"image/png"}))).rejects.toThrow("Could not read");
});
