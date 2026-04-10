import React, { useEffect, useState } from 'react'
import performanceAPI from '../../services/performance'
import GoalList from '../../components/performance/GoalList'
import ReviewList from '../../components/performance/ReviewList'

// Simple NLP search UI for HR/Manager

const ManagerPerformance = () => {
  const [goals, setGoals] = useState([])
  const [reviews, setReviews] = useState([])
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [parsed, setParsed] = useState(null)
  const [searchResults, setSearchResults] = useState([])
  const [searchError, setSearchError] = useState(null)

  const fetchData = async () => {
    try {
      const g = await performanceAPI.listGoals()
      const r = await performanceAPI.listReviews()
      setGoals(g.results || g || [])
      setReviews(r.results || r || [])
    } catch (e) {
      console.error('Error fetching performance data', e)
    }
  }

  useEffect(() => { fetchData() }, [])

  const handleSearch = async () => {
    if (!query || query.trim().length === 0) return
    setSearching(true)
    setSearchError(null)
    try {
      const res = await performanceAPI.nlpSearch(query)
      // api wrapper returns data directly
      setParsed(res.parsed || null)
      setSearchResults(res.results || [])
    } catch (err) {
      console.error('NLP search error', err)
      setSearchError('Search failed')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="page performance-page">
      <div className="page-header">
        <h1>Performance Management</h1>
        <p>Goals, reviews and feedback for your team</p>
      </div>

      <div className="grid two-column">
        <aside className="search-panel">
          <h3>Search Employees (Natural Language)</h3>
          <div className="search-controls">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Find Python developers with ML experience"
              className="input"
            />
            <button className="btn primary" onClick={handleSearch} disabled={searching}>
              {searching ? 'Searching...' : 'Search'}
            </button>
          </div>

          {parsed && (
            <div className="parsed-box">
              <h4>Parsed</h4>
              <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(parsed, null, 2)}</pre>
            </div>
          )}

          {searchError && <div className="error">{searchError}</div>}

          {searchResults.length > 0 && (
            <div className="search-results">
              <h4>Results ({searchResults.length})</h4>
              <ul>
                {searchResults.map(r => (
                  <li key={r.id} className="result-item">
                    <div><strong>{r.name}</strong> — {r.position} ({r.years_of_service} yrs)</div>
                    <div>Department: {r.department}</div>
                    <div>Matched skills: {r.matched_skills && r.matched_skills.join(', ')}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
        <section>
          <h2>Team Goals</h2>
          <GoalList goals={goals} onRefresh={fetchData} />
        </section>

        <section>
          <h2>Reviews</h2>
          <ReviewList reviews={reviews} onRefresh={fetchData} />
        </section>
      </div>
    </div>
  )
}

export default ManagerPerformance
