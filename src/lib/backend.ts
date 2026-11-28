import { headers as requestHeaders } from "next/headers";

export const API_URL=process.env.CONSUMER_API_URL??"http://127.0.0.1:18080";

/** The visitor's address and browser. Without these the API only sees this server's private Docker address. */
export async function visitorHeaders():Promise<Record<string,string>>{
  try{
    const incoming=await requestHeaders();
    const out:Record<string,string>={};
    const forwarded=incoming.get("x-forwarded-for")??incoming.get("x-real-ip");
    if(forwarded)out["X-Forwarded-For"]=forwarded;
    const agent=incoming.get("user-agent");
    if(agent)out["User-Agent"]=agent;
    return out;
  }catch{
    return {};
  }
}

export async function backend(path:string,init:RequestInit={}){return fetch(`${API_URL}${path}`,{...init,headers:{Accept:"application/json",...(await visitorHeaders()),...init.headers},cache:"no-store"})}
export async function responseBody(response:Response){const text=await response.text();if(!text)return null;try{return JSON.parse(text)}catch{return {title:"The service returned an unreadable response"}}}
