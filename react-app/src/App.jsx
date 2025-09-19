import { useState, useEffect } from 'react'
import Papa from 'papaparse'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { format, parseISO, isWithinInterval } from 'date-fns'
import parameterIcon from './assets/parameter-icon.svg'
import lineIcon from './assets/line-icon.svg'
import calendarIcon from './assets/calendar-icon.svg'
import analyticsIcon from './assets/analytics-icon.svg'
import './App.css'

function App() {
  const [csvData, setCsvData] = useState([])
  const [filteredData, setFilteredData] = useState([])
  const [selectedParameter, setSelectedParameter] = useState('')
  const [selectedLine, setSelectedLine] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showGraph, setShowGraph] = useState(false)

  // Available parameters from CSV (excluding time and meter_id as they're not graphable metrics)
  const parameters = [
    { value: 'voltage', label: 'Voltage (V)' },
    { value: 'current', label: 'Current (A)' },
    { value: 'power', label: 'Power (W)' },
    { value: 'energy', label: 'Energy (kWh)' },
    { value: 'inst_energy', label: 'Instantaneous Energy' },
    { value: 'pf', label: 'Power Factor' },
    { value: 'frequency', label: 'Frequency (Hz)' },
    { value: 'thd', label: 'Total Harmonic Distortion (%)' }
  ]

  // Line options based on meter_id
  const lineOptions = [
    { value: '1', label: 'Line 1 (Meter ID: 1)' },
    { value: '2', label: 'Line 2 (Meter ID: 2)' },
    { value: '3', label: 'Line 3 (Meter ID: 3)' }
  ]

  useEffect(() => {
    loadCSVData()
  }, [])

  useEffect(() => {
    if (showGraph) {
      filterData()
    }
  }, [csvData, selectedParameter, selectedLine, fromDate, toDate, showGraph])

  const loadCSVData = async () => {
    try {
      setLoading(true)
      const response = await fetch('/consumption_readings_202509191334.csv')
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      const csvText = await response.text()
      
      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          if (results.errors.length > 0) {
            console.error('CSV parsing errors:', results.errors)
          }
          
          const processedData = results.data
            .filter(row => row.time && row.meter_id) // Only include rows with valid time and meter_id
            .map((row, index) => {
              const timeStr = row.time.trim().replace(/"/g, '')
              return {
                ...row,
                time: new Date(timeStr),
                voltage: parseFloat(row.voltage) || 0,
                current: parseFloat(row.current) || 0,
                power: parseFloat(row.power) || 0,
                energy: parseFloat(row.energy) || 0,
                inst_energy: parseFloat(row.inst_energy) || 0,
                pf: parseFloat(row.pf) || 0,
                frequency: parseFloat(row.frequency) || 0,
                thd: parseFloat(row.thd) || 0,
                meter_id: parseInt(row.meter_id) || 0
              }
            })
            .filter(row => !isNaN(row.time.getTime())) // Remove rows with invalid dates
          
          console.log('Loaded CSV data:', processedData.slice(0, 5)) // Debug log
          setCsvData(processedData)
          setLoading(false)
        },
        error: (error) => {
          console.error('Papa Parse error:', error)
          setError('Failed to parse CSV data')
          setLoading(false)
        }
      })
    } catch (err) {
      console.error('Fetch error:', err)
      setError('Failed to fetch CSV file')
      setLoading(false)
    }
  }

  const filterData = () => {
    if (!selectedParameter || !selectedLine || csvData.length === 0) {
      setFilteredData([])
      return
    }

    let filtered = csvData.filter(row => {
      // Filter by selected line (meter_id)
      if (row.meter_id.toString() !== selectedLine) {
        return false
      }

      // Filter by date range
      const rowDate = row.time
      let dateInRange = true

      if (fromDate) {
        const from = new Date(fromDate)
        dateInRange = dateInRange && rowDate >= from
      }

      if (toDate) {
        const to = new Date(toDate)
        to.setHours(23, 59, 59, 999) // Include the entire end date
        dateInRange = dateInRange && rowDate <= to
      }

      return dateInRange
    })

    // Prepare chart data with actual values
    const chartData = filtered.map(row => ({
      time: format(row.time, 'HH:mm:ss'),
      fullTime: row.time,
      value: row[selectedParameter],
      meter_id: row.meter_id,
      actualTime: format(row.time, 'MMM dd, HH:mm:ss')
    }))

    console.log('Filtered data:', chartData.slice(0, 5)) // Debug log
    setFilteredData(chartData)
  }

  const handleParameterChange = (e) => {
    setSelectedParameter(e.target.value)
  }

  const handleLineChange = (e) => {
    setSelectedLine(e.target.value)
  }

  const handleFromDateChange = (e) => {
    setFromDate(e.target.value)
  }

  const handleToDateChange = (e) => {
    setToDate(e.target.value)
  }

  const handleViewAnalytics = () => {
    if (selectedParameter && selectedLine) {
      setShowGraph(true)
    }
  }

  const getParameterLabel = () => {
    const param = parameters.find(p => p.value === selectedParameter)
    return param ? param.label : selectedParameter
  }

  const getLineLabel = () => {
    const line = lineOptions.find(l => l.value === selectedLine)
    return line ? line.label : `Line ${selectedLine}`
  }

  const getYAxisDomain = () => {
    if (filteredData.length === 0) return ['auto', 'auto'];
    
    const values = filteredData.map(d => d.value).filter(v => !isNaN(v) && isFinite(v));
    if (values.length === 0) return ['auto', 'auto'];
    
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    
    // Add 10% padding to min/max for better visualization
    const padding = (maxValue - minValue) * 0.1;
    const adjustedMin = Math.max(0, minValue - padding); // Don't go below 0 for most energy metrics
    const adjustedMax = maxValue + padding;
    
    return [adjustedMin, adjustedMax];
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <div className="left-section">
            <div className="odisha-logo">
              <img src="/odisa logo.avif" alt="Government of Odisha Logo" />
            </div>
            <div className="government-text">
              Government of Odisha
            </div>
          </div>
          <div className="center-section">
            <div>
              <h1>Micro Grid Monitoring System</h1>
              <p>Advanced monitoring and analytics for smart energy grids</p>
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        <div className="controls-panel">
          <div className="control-group">
            <label htmlFor="parameter-select">
              <img src={parameterIcon} alt="" className="label-icon" />
              Select Parameter:
            </label>
            <select 
              id="parameter-select"
              value={selectedParameter} 
              onChange={handleParameterChange}
              className="parameter-select"
            >
              <option value="">Choose A Parameter...</option>
              {parameters.map(param => (
                <option key={param.value} value={param.value}>
                  {param.label}
                </option>
              ))}
            </select>
          </div>

          <div className="control-group">
            <label htmlFor="line-select">
              <img src={lineIcon} alt="" className="label-icon" />
              Select Line:
            </label>
            <select 
              id="line-select"
              value={selectedLine} 
              onChange={handleLineChange}
              className="parameter-select"
            >
              <option value="">Choose A Line...</option>
              {lineOptions.map(line => (
                <option key={line.value} value={line.value}>
                  {line.label}
                </option>
              ))}
            </select>
          </div>

          <div className="date-controls">
            <div className="control-group">
              <label htmlFor="from-date">
                <img src={calendarIcon} alt="" className="label-icon" />
                From Date:
              </label>
              <input
                id="from-date"
                type="datetime-local"
                value={fromDate}
                onChange={handleFromDateChange}
                className="date-input"
              />
            </div>

            <div className="control-group">
              <label htmlFor="to-date">
                <img src={calendarIcon} alt="" className="label-icon" />
                To Date:
              </label>
              <input
                id="to-date"
                type="datetime-local"
                value={toDate}
                onChange={handleToDateChange}
                className="date-input"
              />
            </div>
          </div>

          <div className="analytics-button-container">
            <button 
              onClick={handleViewAnalytics}
              className="analytics-button"
              disabled={!selectedParameter || !selectedLine}
            >
              <img src={analyticsIcon} alt="" className="button-icon" />
              View Analytics
            </button>
          </div>
        </div>

        <div className="chart-container">
          {loading && (
            <div className="loading">
              <div className="spinner"></div>
              <p>Loading Energy Data...</p>
            </div>
          )}

          {error && (
            <div className="error">
              <p>❌ {error}</p>
            </div>
          )}

          {!loading && !error && !showGraph && (
            <div className="placeholder">
              <div className="placeholder-icon">📊</div>
              <h3>Ready for Analytics</h3>
              <p>Select A Parameter And Line, Then Click "View Analytics" To Display The Energy Monitoring Data.</p>
            </div>
          )}

          {!loading && !error && showGraph && (!selectedParameter || !selectedLine) && (
            <div className="no-data">
              <div className="no-data-icon">⚠️</div>
              <h3>Missing Selection</h3>
              <p>Please Select Both A Parameter And A Line To View Analytics.</p>
            </div>
          )}

          {!loading && !error && showGraph && selectedParameter && selectedLine && filteredData.length === 0 && (
            <div className="no-data">
              <div className="no-data-icon">📈</div>
              <h3>No Readings Available</h3>
              <p>No Data Found For {getParameterLabel()} On {getLineLabel()} In The Selected Date Range. Try Adjusting Your Filters.</p>
            </div>
          )}

          {!loading && !error && showGraph && selectedParameter && selectedLine && filteredData.length > 0 && (
            <div className="chart-wrapper">
              <h3 className="chart-title">
                {getParameterLabel()} - {getLineLabel()}
                {(fromDate || toDate) && (
                  <span className="date-range">
                    {fromDate && ` from ${format(new Date(fromDate), 'MMM dd, yyyy HH:mm')}`}
                    {toDate && ` to ${format(new Date(toDate), 'MMM dd, yyyy HH:mm')}`}
                  </span>
                )}
              </h3>
              {filteredData.length > 50 && (
                <div className="scroll-hint">
                  ← Scroll Horizontally To View All Data Points →
                </div>
              )}
              <div className="chart-scroll-container">
                <ResponsiveContainer 
                  width={Math.max(800, filteredData.length * 15)} 
                  height={450}
                >
                  <LineChart 
                    data={filteredData}
                    margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                  >
                    <CartesianGrid 
                      strokeDasharray="3 3" 
                      stroke="#e2e8f0" 
                      strokeWidth={1}
                    />
                    <XAxis 
                      dataKey="time" 
                      stroke="#64748b"
                      fontSize={13}
                      fontWeight={500}
                      tick={{ fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                      interval={Math.max(0, Math.floor(filteredData.length / 20))}
                    />
                    <YAxis 
                      stroke="#64748b"
                      fontSize={13}
                      fontWeight={500}
                      domain={getYAxisDomain()}
                      tick={{ fill: '#64748b' }}
                      axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                    />
                    <Tooltip 
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                        fontSize: '14px',
                        fontWeight: '500'
                      }}
                      formatter={(value, name) => [
                        <span style={{ color: '#3b82f6', fontWeight: '600' }}>
                          {typeof value === 'number' ? value.toFixed(2) : value}
                        </span>, 
                        getParameterLabel()
                      ]}
                      labelFormatter={(label, payload) => {
                        if (payload && payload[0] && payload[0].payload) {
                          return (
                            <span style={{ color: '#1e293b', fontWeight: '600' }}>
                              ⏰ {payload[0].payload.actualTime}
                            </span>
                          );
                        }
                        return `⏰ ${label}`;
                      }}
                      labelStyle={{ color: '#1e293b', fontWeight: '600', marginBottom: '5px' }}
                    />
                    <Legend 
                      wrapperStyle={{ 
                        paddingTop: '20px', 
                        fontSize: '14px', 
                        fontWeight: '600',
                        color: '#1e293b'
                      }}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="value" 
                      stroke="#3b82f6"
                      strokeWidth={3}
                      dot={{ 
                        fill: '#3b82f6', 
                        strokeWidth: 2, 
                        stroke: '#1e40af', 
                        r: 4 
                      }}
                      activeDot={{ 
                        r: 7, 
                        fill: '#1e40af', 
                        stroke: '#ffffff', 
                        strokeWidth: 3
                      }}
                      name={getParameterLabel()}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="data-summary">
                <div className="summary-item">
                  <strong>Line:</strong> {getLineLabel()}
                </div>
                <div className="summary-item">
                  <strong>Date Range:</strong> {filteredData.length > 0 ? 
                    `${format(filteredData[0].fullTime, 'MMM dd, HH:mm')} - ${format(filteredData[filteredData.length - 1].fullTime, 'MMM dd, HH:mm')}` 
                    : 'N/A'}
                </div>
                <div className="summary-item">
                  <strong>Min Value:</strong> {filteredData.length > 0 ? Math.min(...filteredData.map(d => d.value)).toFixed(2) : 'N/A'}
                </div>
                <div className="summary-item">
                  <strong>Max Value:</strong> {filteredData.length > 0 ? Math.max(...filteredData.map(d => d.value)).toFixed(2) : 'N/A'}
                </div>
                <div className="summary-item">
                  <strong>Average:</strong> {filteredData.length > 0 ? (filteredData.reduce((sum, d) => sum + d.value, 0) / filteredData.length).toFixed(2) : 'N/A'}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default App
