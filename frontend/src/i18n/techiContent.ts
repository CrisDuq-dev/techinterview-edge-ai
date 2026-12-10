import type { Language } from "./translations";

/**
 * Textos de TECHI (agente IA) y del chat con el entrevistador.
 * Las preguntas frecuentes se responden al instante (sin llamar a la IA) y deben reflejar
 * cómo funciona el sistema de verdad; si cambia una regla, se actualiza aquí y en
 * backend/src/services/TechiService.ts (PLATFORM_FACTS).
 */

export interface TechiFaq {
  id: string;
  q: string;
  a: string;
}

type Params = Record<string, string | number>;

const STRINGS = {
  es: {
    title: "TECHI",
    subtitleAi: "Agente IA · responde en segundos",
    subtitleHuman: "Entrevistador · en línea",
    subtitleRequesting: "Conectando…",
    open: "Abrir chat con TECHI",
    hint: "¿Dudas? Pregúntale a TECHI",
    close: "Cerrar chat",
    minimize: "Minimizar",
    intro:
      "¡Hola{name}! Soy TECHI, tu agente IA. Resuelvo dudas sobre la prueba: tiempos, reglas, seguridad y cómo te evalúan. No puedo darte respuestas de las preguntas técnicas. Elige una pregunta o escribe la tuya.",
    introLink:
      "¡Hola! Soy TECHI, tu agente IA. Veo que tu enlace no funciona (venció o ya no es válido). Puedo explicarte qué hacer, o puedes escribirle al entrevistador para que te envíe uno nuevo desde el menú ⋯.",
    langToggle: "Cambiar idioma del chat",
    langMenu: "Idioma del chat",
    langChanged: "TECHI ahora responde en español.",
    faqTitle: "Preguntas frecuentes",
    faqMore: "Ver más ({n})",
    faqLess: "Ver menos",
    placeholderAi: "Escribe tu pregunta…",
    placeholderHuman: "Escribe al entrevistador…",
    placeholderName: "Tu nombre…",
    send: "Enviar",
    options: "Más opciones",
    talkInterviewer: "Hablar con el entrevistador",
    backToTechi: "Volver con TECHI",
    cancelRequest: "Cancelar solicitud",
    askName: "Para avisar al entrevistador necesito tu nombre. ¿Cómo te llamas?",
    requesting: "Comunicando con el entrevistador…",
    requestingHint: "Ya le avisamos. Espera un momento.",
    connected: "Conectado con {name}",
    unavailable:
      "En este momento el entrevistador no se encuentra disponible. Cambio a agente IA y te podré ayudar con tus preguntas.",
    closedByInterviewer: "El entrevistador finalizó el chat.",
    techiBack: "Soy TECHI de nuevo. ¿En qué más te ayudo?",
    leftHuman: "Volviste con TECHI.",
    cancelled: "Cancelaste la solicitud.",
    error:
      "No pude responder ahora mismo. Inténtalo de nuevo o habla con el entrevistador desde el menú ⋯.",
    sendError: "No se pudo enviar el mensaje.",
    typing: "TECHI está escribiendo",
    you: "Tú",
    interviewerRole: "Entrevistador",
    // Panel del entrevistador
    wantsToTalk: "{name} desea comunicarse contigo",
    accept: "Aceptar",
    decline: "Rechazar",
    chatWith: "Chat con {name}",
    online: "Participante · en línea",
    endChat: "Finalizar chat",
    quickGreeting: "Hola, soy {me}, ¿en qué te puedo ayudar?",
    quickWait: "Dame un momento, lo reviso.",
    quickContinue: "Puedes continuar con tu prueba.",
    quickThanks: "Gracias por escribir, ¡mucho éxito!",
    typeMessage: "Escribe un mensaje…",
    emptyThread: "Saluda para empezar la conversación.",
    participantEnded: "El participante finalizó el chat.",
    activeChats: "Chats activos",
    unreadAria: "mensajes sin leer",
  },
  en: {
    title: "TECHI",
    subtitleAi: "AI agent · answers in seconds",
    subtitleHuman: "Interviewer · online",
    subtitleRequesting: "Connecting…",
    open: "Open chat with TECHI",
    hint: "Questions? Ask TECHI",
    close: "Close chat",
    minimize: "Minimize",
    intro:
      "Hi{name}! I'm TECHI, your AI agent. I answer questions about the test: timing, rules, security and how you're evaluated. I can't give you answers to the technical questions. Pick a question or type your own.",
    introLink:
      "Hi! I'm TECHI, your AI agent. I can see your link isn't working (it expired or is no longer valid). I can explain what to do, or you can message the interviewer from the ⋯ menu so they send you a new one.",
    langToggle: "Change chat language",
    langMenu: "Chat language",
    langChanged: "TECHI now replies in English.",
    faqTitle: "Frequently asked questions",
    faqMore: "See more ({n})",
    faqLess: "See less",
    placeholderAi: "Type your question…",
    placeholderHuman: "Write to the interviewer…",
    placeholderName: "Your name…",
    send: "Send",
    options: "More options",
    talkInterviewer: "Talk to the interviewer",
    backToTechi: "Back to TECHI",
    cancelRequest: "Cancel request",
    askName: "To notify the interviewer I need your name. What's your name?",
    requesting: "Contacting the interviewer…",
    requestingHint: "We've let them know. Hang tight.",
    connected: "Connected with {name}",
    unavailable:
      "The interviewer isn't available right now. I'm switching back to the AI agent and I can help you with your questions.",
    closedByInterviewer: "The interviewer ended the chat.",
    techiBack: "TECHI here again. What else can I help you with?",
    leftHuman: "You're back with TECHI.",
    cancelled: "You cancelled the request.",
    error:
      "I couldn't answer right now. Try again or talk to the interviewer from the ⋯ menu.",
    sendError: "The message couldn't be sent.",
    typing: "TECHI is typing",
    you: "You",
    interviewerRole: "Interviewer",
    wantsToTalk: "{name} wants to talk to you",
    accept: "Accept",
    decline: "Decline",
    chatWith: "Chat with {name}",
    online: "Participant · online",
    endChat: "End chat",
    quickGreeting: "Hi, I'm {me}, how can I help you?",
    quickWait: "Give me a moment, I'll check.",
    quickContinue: "You can continue with your test.",
    quickThanks: "Thanks for writing, good luck!",
    typeMessage: "Type a message…",
    emptyThread: "Say hi to start the conversation.",
    participantEnded: "The participant ended the chat.",
    activeChats: "Active chats",
    unreadAria: "unread messages",
  },
} as const;

export type TechiStringKey = keyof (typeof STRINGS)["es"];

/** Texto de TECHI en el idioma indicado, con {parámetros}. */
export function techiText(lang: Language, key: TechiStringKey, params?: Params): string {
  let text: string = STRINGS[lang][key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.split(`{${k}}`).join(String(v));
    }
  }
  return text;
}

/** Cuántas preguntas frecuentes se muestran antes de "Ver más". */
export const FAQ_VISIBLE = 5;

const FAQ: Record<Language, TechiFaq[]> = {
  es: [
    {
      id: "noTest",
      q: "¿Qué pasa si no hago la prueba?",
      a: "Si no la realizas en los 30 minutos que el enlace está habilitado, el enlace queda inhabilitado y no se crea ningún registro de la prueba. Si aún quieres hacerla, pídele al entrevistador un enlace nuevo.",
    },
    {
      id: "tabSwitch",
      q: "¿Qué pasa si cambio de pestaña?",
      a: "Mientras respondes, salir de la pestaña o de la ventana por más de ~1,5 segundos cuenta como infracción. La primera vez recibes una advertencia; la segunda, la prueba se bloquea y ya no puedes continuarla.",
    },
    {
      id: "questionsTime",
      q: "¿Cuántas preguntas son y cuánto tiempo tengo?",
      a: "Lo define el entrevistador: 3, 5 o 7 preguntas, con 3 o 5 minutos por pregunta, o sin límite. Lo ves en la tarjeta «Prueba configurada por el entrevistador» antes de empezar.",
    },
    {
      id: "grading",
      q: "¿Cómo me evalúan?",
      a: "Cada respuesta se califica de 0 a 10 con una rúbrica: precisión técnica, profundidad y claridad, y manejo de casos límite. El promedio es tu nota final y el entrevistador recibe además un resumen.",
    },
    {
      id: "leave",
      q: "¿Qué pasa si salgo de la prueba?",
      a: "Si sales, la prueba queda marcada como Descartada para el entrevistador y no puedes reanudarla. Si vuelves a abrir el enlace, cuenta como un intento nuevo.",
    },
    {
      id: "pause",
      q: "¿Puedo pausar y continuar después?",
      a: "No. En una prueba por enlace no hay pausa: si sales, queda descartada. Solo si se recarga la página o se cae tu internet vuelves a la misma pregunta.",
    },
    {
      id: "timeUp",
      q: "¿Qué pasa si se acaba el tiempo de una pregunta?",
      a: "Tu respuesta se envía sola con lo que alcanzaste a escribir y se califica solo eso. Luego pasas a la siguiente pregunta.",
    },
    {
      id: "reload",
      q: "¿Y si se cae mi internet o recargo la página?",
      a: "Tu avance se guarda: al volver continúas en la misma pregunta y tu borrador se conserva en este navegador.",
    },
    {
      id: "language",
      q: "¿Puedo cambiar el idioma?",
      a: "Sí. Usa el botón ES/EN de la barra superior: las preguntas y el feedback se traducen al idioma que elijas.",
    },
    {
      id: "back",
      q: "¿Puedo volver a una pregunta anterior?",
      a: "No. Las preguntas van en orden y, una vez enviada tu respuesta, no se puede editar ni volver atrás.",
    },
    {
      id: "dontKnow",
      q: "¿Qué hago si no sé la respuesta?",
      a: "Escribe lo que sepas, aunque sea parcial: se califica lo que explicas. Una respuesta vacía o de pocas palabras recibe 0.",
    },
    {
      id: "whoSees",
      q: "¿Quién ve mis resultados?",
      a: "El entrevistador que te envió el enlace ve tu nota, el detalle por pregunta y un resumen de la IA en su centro de control. Tú también puedes abrir tu reporte desde tu historial.",
    },
    {
      id: "retry",
      q: "¿Puedo repetir la prueba?",
      a: "Mientras el enlace esté vigente, sí: cada intento se registra por separado y el entrevistador los ve. Si el enlace venció, pídele uno nuevo.",
    },
    {
      id: "send",
      q: "¿Cómo envío mi respuesta?",
      a: "Escríbela en el recuadro (hasta 8.000 caracteres) y pulsa «Enviar respuesta», o usa Ctrl+Enter (Cmd+Enter en Mac).",
    },
    {
      id: "answers",
      q: "¿Me puedes dar la respuesta de una pregunta?",
      a: "No: la prueba mide lo que tú sabes, así que no ayudo con el contenido de las preguntas. Del resto sí, y si algo no queda claro puedes hablar con el entrevistador desde el menú ⋯.",
    },
  ],
  en: [
    {
      id: "noTest",
      q: "What happens if I don't take the test?",
      a: "If you don't take it within the 30 minutes the link is enabled, the link is disabled and no record of the test is created. If you still want to take it, ask the interviewer for a new link.",
    },
    {
      id: "tabSwitch",
      q: "What happens if I switch tabs?",
      a: "While you answer, leaving the tab or window for more than ~1.5 seconds counts as an infraction. The first time you get a warning; the second time the test is blocked and you can't continue it.",
    },
    {
      id: "questionsTime",
      q: "How many questions are there and how much time do I have?",
      a: "The interviewer decides: 3, 5 or 7 questions, with 3 or 5 minutes per question, or no limit. You can see it on the \"Test configured by the interviewer\" card before you start.",
    },
    {
      id: "grading",
      q: "How am I evaluated?",
      a: "Each answer is scored from 0 to 10 with a rubric: technical accuracy, depth and clarity, and edge cases. The average is your final score and the interviewer also gets a summary.",
    },
    {
      id: "leave",
      q: "What happens if I leave the test?",
      a: "If you leave, the test is marked as Discarded for the interviewer and you can't resume it. If you open the link again, it counts as a new attempt.",
    },
    {
      id: "pause",
      q: "Can I pause and continue later?",
      a: "No. Tests started from a link have no pause: if you leave, it's discarded. Only if the page reloads or your internet drops do you return to the same question.",
    },
    {
      id: "timeUp",
      q: "What happens when a question's time runs out?",
      a: "Your answer is submitted automatically with what you managed to write, and only that is scored. Then you move on to the next question.",
    },
    {
      id: "reload",
      q: "What if my internet drops or I reload the page?",
      a: "Your progress is saved: when you come back you continue on the same question and your draft is kept in this browser.",
    },
    {
      id: "language",
      q: "Can I change the language?",
      a: "Yes. Use the ES/EN button in the top bar: questions and feedback are translated into the language you choose.",
    },
    {
      id: "back",
      q: "Can I go back to a previous question?",
      a: "No. Questions go in order and, once you send your answer, it can't be edited and you can't go back.",
    },
    {
      id: "dontKnow",
      q: "What should I do if I don't know the answer?",
      a: "Write what you know, even if it's partial: what you explain gets scored. An empty answer or one with just a few words gets 0.",
    },
    {
      id: "whoSees",
      q: "Who sees my results?",
      a: "The interviewer who sent you the link sees your score, the per-question detail and an AI summary in their control center. You can also open your report from your history.",
    },
    {
      id: "retry",
      q: "Can I retake the test?",
      a: "While the link is valid, yes: each attempt is recorded separately and the interviewer can see them. If the link expired, ask for a new one.",
    },
    {
      id: "send",
      q: "How do I send my answer?",
      a: "Write it in the box (up to 8,000 characters) and press \"Send answer\", or use Ctrl+Enter (Cmd+Enter on Mac).",
    },
    {
      id: "answers",
      q: "Can you give me the answer to a question?",
      a: "No: the test measures what you know, so I don't help with the questions' content. I can help with everything else, and if something isn't clear you can talk to the interviewer from the ⋯ menu.",
    },
  ],
};

/** Pregunta extra que solo aparece cuando el enlace del participante no funciona. */
const LINK_FAQ: Record<Language, TechiFaq> = {
  es: {
    id: "linkDead",
    q: "Mi enlace no funciona, ¿qué hago?",
    a: "Los enlaces duran 30 minutos y, si el entrevistador genera uno nuevo, el anterior deja de servir. Pídele un enlace nuevo: puedes escribirle desde aquí, en el menú ⋯ → «Hablar con el entrevistador».",
  },
  en: {
    id: "linkDead",
    q: "My link doesn't work, what do I do?",
    a: "Links last 30 minutes and, if the interviewer generates a new one, the old one stops working. Ask them for a new link: you can message them from here, in the ⋯ menu → \"Talk to the interviewer\".",
  },
};

export function techiFaqs(lang: Language, linkProblem = false): TechiFaq[] {
  return linkProblem ? [LINK_FAQ[lang], ...FAQ[lang]] : FAQ[lang];
}
