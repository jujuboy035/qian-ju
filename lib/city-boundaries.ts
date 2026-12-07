import boundaries from './data/japan-city-boundaries.json';
import cities from './data/japan-cities.json';

export const CITY_DATA_VERSION='mlit-n03-2021-s0010-v1';
export type CityMatch={key:string;name:string;prefecture:string};
type Boundary=[string,number[],number[][][]];
const cityIndex:Record<string,CityMatch>=cities;
const polygons:readonly unknown[]=boundaries;

// Ray casting includes boundary segments and excludes polygon holes.
export function inRing(lng:number,lat:number,ring:number[][]):boolean {
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [x,y]=ring[i],[px,py]=ring[j];
  const cross=(lng-x)*(py-y)-(lat-y)*(px-x);
  if(Math.abs(cross)<1e-10&&lng>=Math.min(x,px)&&lng<=Math.max(x,px)&&lat>=Math.min(y,py)&&lat<=Math.max(y,py))return true;
  if((y>lat)!==(py>lat)&&lng<(px-x)*(lat-y)/(py-y)+x)inside=!inside;
 }
 return inside;
}
export function cityAt(lat:number,lng:number):CityMatch|null {
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<20||lat>46||lng<122||lng>154)return null;
 for(const polygon of polygons){
  const [key,b,rings]=polygon as Boundary;
  if(lng<b[0]||lat<b[1]||lng>b[2]||lat>b[3])continue;
  if(inRing(lng,lat,rings[0])&&!rings.slice(1).some(ring=>inRing(lng,lat,ring)))return cityIndex[key]||null;
 }
 // Coastlines and municipality borders are simplified; never guess the nearest city.
 return null;
}
