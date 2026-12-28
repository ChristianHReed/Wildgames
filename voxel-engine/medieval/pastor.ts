/**
 * The pastor of the church at Millwath, and the questions you can put to him. You tap a written question and he gives a
 * written answer: nothing is made up as the game runs, and every answer is read and passed by the game's owner before it
 * goes in (change one only with their say). The teaching is Pentecostal, following the Assemblies of God's Statement of
 * Fundamental Truths; the verses are the King James Bible's numbering.
 */
import type { Node, Talk } from "../game/talk";

export const PASTOR = "Pastor Ambrose";

type Asked = { q: string; a: string; see: string };
export const TOPICS: readonly { label: string; about: readonly Asked[] }[] = [
  { label: "✝️ About Jesus", about: [
    { q: "Who is Jesus?", a: "He is the Son of God, truly God and truly a man. He was born of a virgin, lived without sin, taught, healed the sick, and showed us what the Father is like.", see: "Luke 1:35, John 1:14, Hebrews 4:15, John 14:9" },
    { q: "Why did he die?", a: "To take on himself what our sin deserved. We could not pay that, so he did, willingly, in our place. Because of the cross, anyone who turns to him can be forgiven and made right with God.", see: "Romans 5:8, John 10:18, 1 Peter 2:24" },
    { q: "Did he really rise?", a: "Yes. On the third day he rose, and many saw him alive: Peter, the twelve, and once more than five hundred people together. If he had not, our faith would be empty.", see: "1 Corinthians 15:3-6, 17" },
    { q: "Will he come again?", a: "Yes, as surely as he went up. We look for him to gather his people to himself, and to come back to reign and set all things right. Nobody knows the day or the hour, so live ready, and without fear.", see: "Acts 1:11, 1 Thessalonians 4:16-17, Matthew 24:36" },
  ] },
  { label: "🙏 Being saved", about: [
    { q: "What is sin?", a: "It is going our own way against God, in what we do, say and think, and in the good we leave undone. Everyone has done it, me included. It puts a wall between us and God.", see: "Romans 3:23, James 4:17, Isaiah 59:2" },
    { q: "How can I be saved?", a: "Turn from your sin and trust Jesus as Lord. It is a gift. No coin can buy it and no good deed can earn it. Tell him so in your own words. He hears you.", see: "Acts 3:19, Romans 10:9, Ephesians 2:8-9" },
    { q: "Why be baptised in water?", a: "Jesus told his followers to. A believer goes right under and comes up again: the old life buried, a new one begun. The water does not save you. Christ does. So we baptise those who already believe.", see: "Matthew 28:19, Romans 6:4, Acts 8:36-38" },
    { q: "What happens when I die?", a: "Those who trust Christ go to be with him, and one day he will raise them up. Every one of us will answer to God, and those who turn him away are parted from him for ever. So do not put him off.", see: "2 Corinthians 5:8, John 11:25, Hebrews 9:27, Matthew 25:46" },
  ] },
  { label: "🕊 The Holy Spirit", about: [
    { q: "Who is the Holy Spirit?", a: "He is God, one with the Father and the Son. He is a person, not a force. He shows us our need of Christ, lives in those who believe, comforts them, and grows in them love, joy and peace.", see: "Acts 5:3-4, John 14:16-17, John 16:8, Galatians 5:22-23" },
    { q: "What is being baptised in the Spirit?", a: "A gift Jesus promised to those who believe: power to live for him and to tell others about him. The first believers were filled at Pentecost. We hold it is for every believer still, so ask for it.", see: "Acts 1:8, Acts 2:38-39, Luke 11:13" },
    { q: "What is speaking in tongues?", a: "Praying and praising in a language you never learned, as the Spirit gives it. We hold it is the first outward sign of being filled, as at Pentecost. It makes nobody better than another, and without love it is only noise.", see: "Acts 2:4, Acts 10:44-46, 1 Corinthians 14:2, 1 Corinthians 13:1" },
    { q: "Does God still heal?", a: "Yes. We pray for the sick and anoint them with oil, as James wrote. Not everyone is healed in this life, and that is not always for want of faith. So pray, and see a healer too.", see: "James 5:14-15, 2 Corinthians 12:9" },
  ] },
  { label: "📖 God, the Bible and prayer", about: [
    { q: "Who is God?", a: "There is one God, who made heaven and earth: Father, Son and Holy Spirit, three persons and one God. He is holy, he is good, and he wants you to know him.", see: "Genesis 1:1, Deuteronomy 6:4, Matthew 28:19" },
    { q: "What is the Bible?", a: "God's own word, written by people he moved to write it. We hold it true, and it rules what we believe and how we live. If I tell you something it does not, trust the book over me.", see: "2 Timothy 3:16, 2 Peter 1:21, Acts 17:11" },
    { q: "How do I pray?", a: "Speak to God plainly, as a child to a good father, in the name of Jesus. Thank him, own your wrongs, and ask for what you and others need. Jesus gave a pattern that begins, Our Father which art in heaven.", see: "Matthew 6:9, Philippians 4:6, John 16:23" },
    { q: "What are the bread and the cup?", a: "Jesus gave them the night he was betrayed. The bread speaks of his body and the cup of his blood, given for us. We eat and drink to remember him until he comes, and we search our own hearts first.", see: "1 Corinthians 11:23-28" },
  ] },
];
/** the one question that is the story's (the world after Ragnarok) as much as the church's */
export const OLD_GODS: Asked = { q: "The old gods fell at Ragnarok. Where was yours?", a: "He was not in that fight, and nothing in it could reach him. Those you called gods could be killed, and many were. The One I preach made the sun and sea before any of them, and he has no end. The one death he met, he chose, and he rose from it.", see: "Psalm 90:2, 1 Corinthians 8:5-6, Revelation 1:18" };

export function pastorTalk(): Talk {
  const bye = { label: "👋 Goodbye", next: "bye" }, back = { label: "↩ Something else", next: "more" };
  // (five buttons fit a phone on its side without scrolling; the cross at the top says goodbye too)
  const menu = () => [...TOPICS.map((t, i) => ({ label: t.label, next: `t${i}` })), { label: "❓ The old gods", next: "old" }];
  const said = (x: Asked) => `${x.a} (${x.see})`;
  const nodes: Record<string, Node> = {
    hi: { text: "Peace to you. I am Ambrose, the pastor here. Ask me what you like. No question is too plain.", choices: menu() },
    more: { text: "What else would you like to ask?", choices: menu() },
    old: { text: `“${OLD_GODS.q}” ${said(OLD_GODS)}`, choices: [back, bye] },
    bye: { text: "God keep you. The door is open.", choices: [{ label: "👋 Bye", act: "close" }] },
  };
  TOPICS.forEach((t, i) => {
    nodes[`t${i}`] = { text: "Ask away.", choices: [...t.about.map((x, j) => ({ label: x.q, next: `q${i}-${j}` })), back] };
    t.about.forEach((x, j) => { nodes[`q${i}-${j}`] = { text: said(x), choices: [{ label: "💬 Another like that", next: `t${i}` }, back, bye] }; });
  });
  return { name: PASTOR, role: "Pastor", icon: "⛪", start: "hi", nodes };
}
