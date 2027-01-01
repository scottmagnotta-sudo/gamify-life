/** Simple line icons. Anything else stored as an icon, such as an emoji, is shown as text. */
export const ICONS: Record<string, string> = {
  dumbbell: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12', heart: 'M12 20C6 15.500 3 12.300 3 8.800A4.700 4.700 0 0 1 12 6.700a4.700 4.700 0 0 1 9 2.100c0 3.500-3 6.700-9 11.200Z',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6Z', briefcase: 'M3 8h18v12H3ZM8 8V4h8v4M3 13h18', coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15 9c-1-1-2-1.300-3-1.300-1.700 0-3 .8-3 2.100 0 3 6 1.400 6 4.300 0 1.400-1.300 2.200-3 2.200-1.200 0-2.300-.4-3-1.300M12 6v12',
  book: 'M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2ZM12 6v14', home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4Z', flag: 'M5 21V4M5 5h14l-3 4 3 4H5',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', star: 'm12 3 2.700 6 6.300.700-4.700 4.300 1.300 6.500L12 17.200 6.400 20.500 7.700 14 3 9.700 9.300 9Z',
  flame: 'M12 3c1 4 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2.500 1.500-4 2.500-5.500.5 1.500 1 2 2 2.500 0-3 0-5 1-8Z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  moon: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10Z', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z', mountain: 'M2 20 9 7l4 7 2-3 7 9Z', leaf: 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15ZM5 19l8-8',
  people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2 20c0-4 3-6 7-6s7 2 7 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.500.700 4 2.500 4 5.500', pen: 'M4 20l1-5L16 4l4 4L9 19Z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 3', music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
}
export const Icon = ({ name, size = 22 }: { name: string; size?: number }) => ICONS[name] ? (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={ICONS[name]} /></svg>
) : <span aria-hidden className="shrink-0 leading-none" style={{ fontSize: size * 0.9 }}>{name}</span>
