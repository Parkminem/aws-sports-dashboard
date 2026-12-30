import { useEffect, useState } from 'react'

const baseline = 100
const axisRadius = 10

function barStyle(factor) {
  const difference = factor - baseline
  const width = Math.min(Math.abs(difference) / axisRadius * 50, 50)
  return { left: `${50 - (difference < 0 ? width : 0)}%`, width: `${width}%` }
}

export default function App() {
  const [result, setResult] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadParks() {
      try {
        const response = await fetch('/api/parks', { signal: controller.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const parks = await response.json()
        setResult({ status: 'ready', parks })
      } catch {
        if (!controller.signal.aborted) {
          setResult({ status: 'error' })
        }
      }
    }

    loadParks()
    return () => controller.abort()
  }, [attempt])

  function retry() {
    setResult({ status: 'loading' })
    setAttempt((current) => current + 1)
  }

  return (
    <main>
      <header>
        <h1>KBO 구장별 득점 환경</h1>
        <p>구장 효과만 반영한 득점 지수입니다. 기준값 100보다 높을수록 득점에 유리한 환경을 뜻합니다.</p>
      </header>

      <section className="comparison" aria-labelledby="comparison-title">
        <h2 id="comparison-title">구장별 파크 팩터</h2>
        {result.status === 'loading' && <p role="status">구장 데이터를 불러오는 중입니다.</p>}
        {result.status === 'error' && (
          <div role="alert">
            <p>구장 데이터를 불러올 수 없습니다. API가 실행 중인지 확인하세요.</p>
            <button type="button" onClick={retry}>다시 불러오기</button>
          </div>
        )}
        {result.status === 'ready' && (
          <table>
            <thead>
              <tr>
                <th scope="col">구장</th>
                <td className="scale" aria-hidden="true">
                  <span>{baseline - axisRadius}</span><strong>{baseline}</strong><span>{baseline + axisRadius}</span>
                </td>
                <th scope="col" className="result">지수</th>
              </tr>
            </thead>
            <tbody>
              {result.parks.map((park) => (
                <tr key={park.name}>
                  <th scope="row">{park.name}</th>
                  <td className="track-cell" aria-hidden="true">
                    <div className="track">
                      <span className={park.factor < baseline ? 'bar bar-low' : 'bar'} style={barStyle(park.factor)} />
                    </div>
                  </td>
                  <td className="result">{park.factor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  )
}
