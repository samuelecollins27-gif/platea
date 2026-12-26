/** «**14 film** in **5 cinema**»: what is between asterisks stands out. */
export const bold = (text: string) => text.split('**').map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))
