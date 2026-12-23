import { PageTabs, PageTab } from "@/components/ui/page-tabs";
import { companyDateString, companyDayBounds } from "@/lib/company-time";
import { CouponBulkGeneratePage } from "../coupon-bulk-generate";
import { CouponsListPage } from "../coupons-list";
import { useAdminCapability } from "@/lib/admin-permissions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { fetchApi } from "@/lib/api-client";
import { ui } from "@/lib/ui-text";
import { rewardImageFileToDataUrl } from "@/lib/reward-image";
interface PointType { id: string; code: string; name: string; redeemable: boolean; isActive: boolean; archivedAt: string | null }
interface Reward { id: string; voucherCodesEnabled?: boolean; name: string; description: string | null; stock: number | null; imageUrl: string | null; category: string | null; tierRequired: string | null; availableFrom: string | null; availableUntil: string | null; isActive: boolean; rewardType: string; creditPrice: number | null; faceValueMinor: number | null; currency: string | null; deliveryInstructions: string | null; pointPrices: { pointTypeId: string; amount: number }[] }
const localInput = (value: string | null) => value ? companyDateString(new Date(value)) : "";
const control = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const whole = (value: string) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value));
export function RewardsEditorPage(): JSX.Element {
  const { id } = useParams<{ id: string }>(), navigate = useNavigate(), client = useQueryClient();
  const [name,setName] = useState(""), [description,setDescription] = useState(""), [stock,setStock] = useState(""), [imageUrl,setImage] = useState(""), [category,setCategory] = useState(""), [tierRequired,setTier] = useState("");
  const [availableFrom,setFrom] = useState(""), [availableUntil,setUntil] = useState(""), [isActive,setActive] = useState(false);
  const [rewardType,setType] = useState("VOUCHER"), [creditPrice,setPrice] = useState(""), [faceValue,setFaceValue] = useState(""), [currency,setCurrency] = useState(""), [deliveryInstructions,setDelivery] = useState("");
  const [saveMessage,setSaveMessage] = useState("");
  const [voucherCodesEnabled, setVoucherCodesEnabled] = useState(true);
  const [codesActivated, setCodesActivated] = useState(false);
  const canManageCodes = useAdminCapability("coupon.manage"), canViewCodes = useAdminCapability("coupon.view");
  const initialized = useRef(false);
  const imageVersion = useRef(0);
  const [imageLoading,setImageLoading] = useState(false), [imageError,setImageError] = useState("");
  const uploadImage = async (file?: File) => {
    if (!file) return;
    const version=++imageVersion.current;
    setImageLoading(true);setImageError("");
    try { const image=await rewardImageFileToDataUrl(file);if(version===imageVersion.current)setImage(image); }
    catch(error) { if(version===imageVersion.current)setImageError(ui(error instanceof Error ? error.message : "Could not read this image. Try another file.")); }
    finally { if(version===imageVersion.current)setImageLoading(false); }
  };
  const [accepted,setAccepted] = useState<string[]>([]), [error,setError] = useState("");
  const pointTypes = useQuery({ queryKey: ["point-types","reward-editor"], queryFn: () => fetchApi<PointType[]>("/point-types") });
  const tiers = useQuery({ queryKey: ["tiers"], queryFn: () => fetchApi<{id:string;name:string}[]>("/admin/tiers") });
  const policy = useQuery({ queryKey: ["credit-policy"], queryFn: () => fetchApi<{ creditValue: {valueMinor:number;currency:string} | null }>("/credit-policy") });
  const existing = useQuery({ queryKey: ["reward","admin",id], queryFn: () => fetchApi<Reward>(`/admin/rewards/${id}`), enabled: Boolean(id) });
  const types = (pointTypes.data ?? []).filter((type) => type.isActive && !type.archivedAt && type.redeemable && ["P","R"].includes(type.code));
  useEffect(() => { const reward=existing.data; if (!reward) return; setVoucherCodesEnabled(reward.voucherCodesEnabled ?? false); setName(reward.name); setDescription(reward.description??""); setStock(reward.stock?.toString()??""); setImage(reward.imageUrl??""); setCategory(reward.category??""); setTier(reward.tierRequired??""); setFrom(localInput(reward.availableFrom)); setUntil(localInput(reward.availableUntil)); setActive(reward.isActive); setType(reward.rewardType??"VOUCHER"); setPrice(reward.creditPrice?.toString() ?? (new Set(reward.pointPrices.map((price)=>price.amount)).size===1 ? String(reward.pointPrices[0]?.amount??"") : "")); setAccepted(reward.pointPrices.map((price)=>price.pointTypeId)); setFaceValue(reward.faceValueMinor==null ? "" : String(reward.faceValueMinor/100)); setCurrency(reward.currency??""); setDelivery(reward.deliveryInstructions??""); },[existing.data]);
  useEffect(() => { if (!id && !initialized.current && types.length) { initialized.current = true; setAccepted(types.map((type)=>type.id)); } }, [id,accepted.length,types]);
  const allowed = rewardType === "CASH" ? types.filter((type)=>type.code==="P") : types;
  const selected = allowed.filter((type)=>accepted.includes(type.id));
  const save = useMutation({ mutationFn: () => fetchApi<Reward>(id ? `/admin/rewards/${id}` : "/admin/rewards", { method:id?"PATCH":"POST", body: JSON.stringify({ name:name.trim(), description:description.trim()||null, voucherCodesEnabled: rewardType === "VOUCHER" && voucherCodesEnabled, rewardType, creditPrice:Number(creditPrice), pointPrices:selected.map((type)=>({pointTypeId:type.id,amount:Number(creditPrice)})), stock:stock===""?null:Number(stock), imageUrl:imageUrl||null, category:category||null, tierRequired:tierRequired||null, availableFrom:availableFrom?companyDayBounds(availableFrom, availableFrom).from:null, availableUntil:availableUntil?companyDayBounds(availableUntil, availableUntil).to:null, isActive, faceValueMinor:rewardType!=="CASH"&&faceValue?Math.round(Number(faceValue)*100):null, currency:currency||null, deliveryInstructions:deliveryInstructions||null }) }), onSuccess: async(saved)=>{setSaveMessage(ui("Reward saved."));await client.invalidateQueries({queryKey:["rewards"]}); if(rewardType === "VOUCHER") { if(!id) navigate(`/rewards/${saved.id}/edit`); else { await client.invalidateQueries({queryKey:["reward","admin",id]}); setError(""); } } else navigate("/rewards");}, onError:(error:Error)=>setError(error.message) });
  const saveReasons: string[] = [];
  if (save.isPending) saveReasons.push(ui("Saving…"));
  if (imageLoading) saveReasons.push(ui("Wait for the image to finish uploading."));
  if (imageError) saveReasons.push(imageError);
  if (!name.trim()) saveReasons.push(ui("Enter a reward name."));
  if (!whole(creditPrice) || Number(creditPrice)<=0) saveReasons.push(ui("Enter a positive whole number for Credit price."));
  if (stock!=="" && !whole(stock)) saveReasons.push(ui("Stock must be a whole number of zero or more, or blank for unlimited."));
  if (!selected.length) saveReasons.push(ui("Select at least one accepted wallet."));
  if (pointTypes.isError) saveReasons.push(ui("Could not load accepted wallets. Reload this page."));
  if (!/^[A-Z][A-Z0-9_]*$/.test(rewardType)) saveReasons.push(ui("Choose a reward type."));
  if (rewardType!=="CASH" && faceValue!=="" && (!/^\d+(\.\d{1,2})?$/.test(faceValue) || Number(faceValue)<=0)) saveReasons.push(ui("Voucher value must be greater than zero, with at most two decimal places."));
  if ((currency!=="" && !/^[A-Z]{3}$/.test(currency)) || (rewardType!=="CASH" && faceValue!=="" && !currency)) saveReasons.push(ui("Enter a three-letter currency code, for example VND."));
  if (id && existing.isLoading) return <div className="max-w-3xl space-y-4"><Link to="/rewards">← {ui("Back")}</Link><p role="status">{ui("Loading reward…")}</p></div>;
  if (id && existing.isError) return <div className="max-w-3xl space-y-4"><Link to="/rewards">← {ui("Back")}</Link><div role="alert" className="space-y-3 rounded-md border border-destructive/30 p-4"><p className="font-medium text-destructive">{ui("Could not load this reward.")}</p><p className="text-sm text-muted-foreground">{existing.error instanceof Error ? existing.error.message : ui("Check your connection and try again.")}</p><Button type="button" variant="outline" onClick={() => { void existing.refetch(); }}>{ui("Try again")}</Button></div></div>;
  return <div className="max-w-3xl space-y-5"><Link to="/rewards">← {ui("Back")}</Link><h1 className="text-2xl font-bold">{ui(id?"Edit reward":"New reward")}</h1>
    <p className="text-sm text-muted-foreground">{ui("Set one total credit price. Cash rewards use P-credit only; other rewards can accept P-credit, R-credit or both.")}</p>
    <p className="text-sm text-muted-foreground">{ui("All validity times use Vietnam time (UTC+7).")}</p>
    <Card><CardHeader><CardTitle>{ui("Reward details")}</CardTitle><CardDescription>{ui("Choose a type, set its credit price and add any instructions the member needs to receive it.")}</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <div><Label htmlFor="reward-name">{ui("Name")}</Label><Input id="reward-name" value={name} onChange={(e)=>setName(e.target.value)} /></div>
      <div><Label htmlFor="reward-type">{ui("Reward type")}</Label><select id="reward-type" className={control} value={rewardType} onChange={(e)=>{setType(e.target.value);if(e.target.value==="VOUCHER")setVoucherCodesEnabled(true);}}>{[["VOUCHER","Voucher"],["PHYSICAL_GIFT","Physical gift"],["TIME_OFF","Days off"],["CASH","Cash voucher"]].map(([value,label])=><option key={value} value={value}>{ui(label!)}</option>)}{!["VOUCHER","PHYSICAL_GIFT","TIME_OFF","CASH"].includes(rewardType)&&<option value={rewardType}>{rewardType}</option>}</select></div>
      <div className="md:col-span-2"><Label htmlFor="reward-description">{ui("Description")}</Label><Textarea id="reward-description" value={description} onChange={(e)=>setDescription(e.target.value)} /></div>
      <div><Label htmlFor="reward-price">{ui("Credit price")}</Label><Input id="reward-price" inputMode="numeric" value={creditPrice} onChange={(e)=>setPrice(e.target.value)} /><p className="text-xs text-muted-foreground">{ui("One total credit price, even when members combine P-credit and R-credit.")}</p></div>
      <div><Label htmlFor="reward-stock">{ui("Stock")}</Label><Input id="reward-stock" inputMode="numeric" value={stock} placeholder={ui("Unlimited")} onChange={(e)=>setStock(e.target.value)} /></div>
      <div className="space-y-2 rounded-md border p-3 md:col-span-2"><Label>{ui("Accepted wallets")}</Label>{allowed.map((type)=><label key={type.id} className="flex items-center gap-2"><input type="checkbox" checked={accepted.includes(type.id)} onChange={(e)=>setAccepted(e.target.checked?[...accepted,type.id]:accepted.filter((entry)=>entry!==type.id))} />{type.name} ({type.code})</label>)}{rewardType==="CASH"&&<p className="text-sm">{ui("Cash vouchers accept P-credit only. Value uses the effective company credit value at confirmation.")}</p>}</div>
      {rewardType==="CASH" ? <p className="rounded-md border p-3 md:col-span-2">{policy.data?.creditValue && whole(creditPrice) ? `${ui("Cash voucher value")}: ${(Number(creditPrice)*policy.data.creditValue.valueMinor/100).toLocaleString()} ${policy.data.creditValue.currency}` : ui("Configure the company credit value in Program Book before cash redemption is available.")}</p> : <div><Label htmlFor="reward-face">{ui("Voucher value (optional)")}</Label><Input id="reward-face" inputMode="decimal" value={faceValue} onChange={(e)=>setFaceValue(e.target.value)} /></div>}
      <div><Label htmlFor="reward-currency">{ui("Currency (blank uses company currency for cash)")}</Label><Input id="reward-currency" maxLength={3} value={currency} onChange={(e)=>setCurrency(e.target.value.toUpperCase())} /></div>
      <div className="md:col-span-2"><Label htmlFor="reward-delivery">{ui("Receipt instructions")}</Label><Textarea id="reward-delivery" value={deliveryInstructions} onChange={(e)=>setDelivery(e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="reward-image">{ui("Upload image")}</Label><Input id="reward-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={save.isPending} onChange={event=>{void uploadImage(event.target.files?.[0]);event.target.value="";}} /><p className="text-xs text-muted-foreground">{ui("PNG, JPG, WebP or GIF, up to 5 MB. The image is resized and saved with this reward.")}</p>
        {imageLoading && <p role="status" className="text-xs">{ui("Uploading image…")}</p>}
        {imageError && <p role="alert" className="text-xs text-destructive">{imageError}</p>}
        {imageUrl && <img src={imageUrl} alt={ui("Reward image preview")} className="h-28 w-40 rounded border object-contain" />}
        {(imageUrl || imageLoading || imageError) && <Button type="button" variant="outline" size="sm" disabled={save.isPending} onClick={()=>{imageVersion.current++;setImage("");setImageLoading(false);setImageError("");}}>{ui("Remove image")}</Button>}
      </div>
      <div><Label htmlFor="reward-category">{ui("Category")}</Label><Input id="reward-category" value={category} onChange={(e)=>setCategory(e.target.value)} /></div>
      <div><Label htmlFor="reward-tier">{ui("Tier required")}</Label><select id="reward-tier" className={control} value={tierRequired} onChange={(e)=>setTier(e.target.value)}><option value="">{ui("All tiers")}</option>{tiers.data?.map((tier)=><option key={tier.id} value={tier.name}>{tier.name}</option>)}</select></div>
      <div><Label htmlFor="available-from">{ui("Available from")}</Label><Input id="available-from" type="date" value={availableFrom} onChange={(e)=>setFrom(e.target.value)} /></div>
      <div><Label htmlFor="available-until">{ui("Available until")}</Label><Input id="available-until" type="date" value={availableUntil} onChange={(e)=>setUntil(e.target.value)} /></div>
      <div className="flex items-center gap-3"><Label htmlFor="reward-active">{ui("Active in catalog")}</Label><Switch id="reward-active" checked={isActive} onCheckedChange={setActive} /></div>

    </CardContent></Card>{error&&<p role="alert" className="text-destructive">{error}</p>}
    <Button disabled={saveReasons.length > 0} disabledReason={saveReasons.join(" ")} onClick={()=>save.mutate()}>{ui(save.isPending?"Saving…":!id && rewardType === "VOUCHER"?"Save voucher and manage codes":"Save reward")}</Button>
    {saveMessage && <p role="status" className="text-sm text-green-700">{saveMessage}</p>}
    {rewardType === "VOUCHER" && <Card><CardHeader><CardTitle>{ui("Voucher coupon codes")}</CardTitle><CardDescription>{ui("A redemption receives one private, single-use code from this voucher inventory. Issued codes are never assigned to another member.")}</CardDescription></CardHeader><CardContent className="space-y-5">
      <label className="flex items-center gap-2"><input type="checkbox" disabled={!id || codesActivated || Boolean(existing.data?.voucherCodesEnabled)} checked={voucherCodesEnabled} onChange={e=>setVoucherCodesEnabled(e.target.checked)} />{ui("Issue a coupon code when members redeem this voucher")}</label>
      {!id ? <p>{ui("Save this voucher first, then generate codes or add existing unused codes below. Members cannot redeem a code-based voucher until eligible codes are available.")}</p> : <>
        <PageTabs label="Voucher code sections" defaultValue="inventory" tabs={[{value:"generate",label:"Generate codes",show:canManageCodes && voucherCodesEnabled},{value:"inventory",label:"Code inventory",show:canViewCodes},{value:"attach",label:"Add existing codes",show:canViewCodes}]}>
        {canManageCodes && voucherCodesEnabled && <PageTab value="generate"><CouponBulkGeneratePage rewardId={id} embedded onGenerated={()=>{setVoucherCodesEnabled(true);setCodesActivated(true);setSaveMessage(ui("Private code issuance is enabled."));void client.invalidateQueries({queryKey:["coupons"]});}} /></PageTab>}
        {canViewCodes && <><PageTab value="inventory"><CouponsListPage key={`inventory-${id}`} rewardId={id} embedded /></PageTab><PageTab value="attach"><CouponsListPage unassigned attachToRewardId={id} embedded onAttached={()=>{setVoucherCodesEnabled(true);setCodesActivated(true);}} /></PageTab></>}
        </PageTabs>
      </>}
    </CardContent></Card>}

  </div>;
}
