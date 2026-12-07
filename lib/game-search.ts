// Explicit aliases only: never guess an arbitrary translation or a provider game ID.
const aliases:Record<string,string>={
 'スターデューバレー':'Stardew Valley',
 '星露谷':'Stardew Valley','星露谷物语':'Stardew Valley','星露谷物語':'Stardew Valley',
 '饥荒':"Don't Starve",'飢荒':"Don't Starve",'饥荒联机版':"Don't Starve Together",'饥荒联机':"Don't Starve Together",'飢荒聯機版':"Don't Starve Together",
 '双人成行':'It Takes Two','雙人成行':'It Takes Two','胡闹厨房':'Overcooked','胡鬧廚房':'Overcooked','胡闹厨房2':'Overcooked 2','胡鬧廚房2':'Overcooked 2',
 '泰拉瑞亚':'Terraria','泰拉瑞亞':'Terraria','幻兽帕鲁':'Palworld','幻獸帕魯':'Palworld','艾尔登法环':'Elden Ring','艾爾登法環':'Elden Ring'
};
export function gameSearchTerm(query:string){return aliases[query.trim().normalize('NFKC')]||query.trim()}
function normalize(value:string){return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')}
export function relevantGames(items:{id:number;name:string}[],term:string){
 const key=normalize(term);if(!key)return [];
 return items.map((game,index)=>{const name=normalize(game.name||'');const score=name===key?100:name.startsWith(key)?80:name.includes(key)?60:0;return {game,index,score}}).filter(item=>item.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,9).map(item=>item.game);
}
