import './globals.css';
export const metadata = {title:'朝夕小记 | AccountA 和 AccountB', manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:'朝夕小记',statusBarStyle:'default'},icons:{apple:'/icons/icon-192.png'},description:'属于 AccountA 和 AccountB 的双人手账，记录日常、一起做事，慢慢了解彼此。'};
export const viewport={themeColor:'#fcf9f1',width:'device-width',initialScale:1};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body>{children}</body></html>}
