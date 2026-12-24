/** Проверка платформы, что сайт жив. ИИ и Туту не трогает: их сбой не повод перезапускать сервис. */
export const dynamic = 'force-static';

export const GET = () => new Response('ok');
