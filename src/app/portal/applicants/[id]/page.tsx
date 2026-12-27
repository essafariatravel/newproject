import {TravellerRecord} from "./traveller-record";
import "../directory-panorama.css";

export const dynamic="force-dynamic";

export default async function TravellerPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  return <TravellerRecord id={id}/>;
}
