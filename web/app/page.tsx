import Trip from '@/components/Trip.tsx';

export default function Page() {
  return <>
    <Trip>
      <div className="nav">
        <a href="/" className="logo"><img src="/assets/logo-white.png" alt="Туту" width={127} /></a>
      </div>
      <h1>Вся поездка одной суммой</h1>
      <p className="lead">Посчитаем дорогу, отель и траты на месте. Покажем, где сэкономить, а где добавить комфорта.</p>
    </Trip>
    <p className="wrap legal">Билеты и отели: цены Туту на момент поиска, итоговая сумма на странице оплаты. Еду, транспорт по городу и досуг оценивает ИИ по открытым источникам, он может ошибаться. Прототип для хакатона.</p>
    <footer className="foot"><div className="wrap"><img src="/assets/logo-white.png" alt="Туту" width={127} />
      <nav aria-label="О компании"><a href="https://www.tutu.ru/contacts/">Контакты</a></nav></div></footer>
  </>;
}
