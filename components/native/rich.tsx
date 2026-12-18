export function rich(value=''){
 return value.split(/(\[[^\]]+\]\([^)]+\))/).map((part,i)=>{const m=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);return m?<a key={i} href={m[2]}>{m[1]}</a>:part})
}
