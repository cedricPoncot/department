import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static targets = ["map", "visitedCount", "progress", "roulette", "rouletteCode", "rouletteName", "dialog", "form", "code", "codeLabel", "dialogName", "visitedOn", "description", "photo", "photoPreview", "tripsData"]

  async connect() {
    this.trips = JSON.parse(this.tripsDataTarget.textContent)
    this.trips = Object.fromEntries(this.trips.map(trip => [trip.code, trip]))
    this.updateProgress()
    this.zoomLevel = 1
    this.baseViewBox = { x: 0, y: 0, width: 760, height: 650 }
    this.pan = { x: 0, y: 0 }
    this.dragging = false
    this.mapTarget.addEventListener("wheel", event => this.handleWheel(event), { passive: false })
    this.mapTarget.addEventListener("pointerdown", event => this.startDrag(event))
    this.mapTarget.addEventListener("pointermove", event => this.dragMap(event))
    this.mapTarget.addEventListener("pointerup", event => this.endDrag(event))
    this.mapTarget.addEventListener("pointercancel", event => this.endDrag(event))
    this.mapTarget.addEventListener("pointerleave", event => this.endDrag(event))
    const response = await fetch(this.element.dataset.mapDataUrl)
    this.geojson = await response.json()
    this.renderMap()
    this.photoTarget.addEventListener("change", event => this.previewPhoto(event))
  }

  renderMap() {
    const svg = this.mapTarget
    svg.replaceChildren()
    const mainland = this.geojson.features.filter(feature => !feature.properties.code.startsWith("97"))
    const coordinates = mainland.flatMap(feature => this.allCoordinates(feature.geometry.coordinates))
    const bounds = this.coordinateBounds(coordinates)
    const { minLon, maxLon, minLat, maxLat } = bounds

    mainland.forEach(feature => {
      const code = feature.properties.code
      const path = this.makePath(feature.geometry, point => [
        40 + (point[0] - minLon) / (maxLon - minLon) * 680,
        20 + (maxLat - point[1]) / (maxLat - minLat) * 510
      ])
      this.styleDepartment(path, code)
      svg.appendChild(path)

      const departmentCoordinates = this.allCoordinates(feature.geometry.coordinates)
      let centerX = 0, centerY = 0
      departmentCoordinates.forEach(point => {
        centerX += 40 + (point[0] - minLon) / (maxLon - minLon) * 680
        centerY += 20 + (maxLat - point[1]) / (maxLat - minLat) * 510
      })
      centerX /= departmentCoordinates.length
      centerY /= departmentCoordinates.length
      svg.appendChild(this.makeDepartmentLabel(code, centerX, centerY))
    })

    const overseas = this.geojson.features.filter(feature => feature.properties.code.startsWith("97"))
    overseas.forEach((feature, index) => {
      const code = feature.properties.code
      const coordinates = this.allCoordinates(feature.geometry.coordinates)
      const { minLon, maxLon, minLat, maxLat } = this.coordinateBounds(coordinates)
      const baseX = 20 + index * 138
      const path = this.makePath(feature.geometry, point => [
        baseX + (point[0] - minLon) / (maxLon - minLon) * 118,
        570 + (maxLat - point[1]) / (maxLat - minLat) * 52
      ])
      this.styleDepartment(path, code)
      svg.appendChild(path)
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text")
      label.setAttribute("x", baseX + 59)
      label.setAttribute("y", "638")
      label.setAttribute("text-anchor", "middle")
      label.setAttribute("class", "overseas-label")
      label.textContent = code
      svg.appendChild(label)
    })
  }

  makeDepartmentLabel(code, x, y) {
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text")
    label.setAttribute("x", x)
    label.setAttribute("y", y)
    label.setAttribute("text-anchor", "middle")
    label.setAttribute("dominant-baseline", "central")
    label.setAttribute("class", "department-label")
    label.setAttribute("pointer-events", "none")
    label.textContent = code
    return label
  }

  allCoordinates(coordinates) {
    if (coordinates.length === 2 && typeof coordinates[0] === "number" && typeof coordinates[1] === "number") {
      return [coordinates]
    }
    return coordinates.flatMap(item => this.allCoordinates(item))
  }

  coordinateBounds(coordinates) {
    let minLon = Infinity, maxLon = -Infinity
    let minLat = Infinity, maxLat = -Infinity
    coordinates.forEach(point => {
      minLon = Math.min(minLon, point[0])
      maxLon = Math.max(maxLon, point[0])
      minLat = Math.min(minLat, point[1])
      maxLat = Math.max(maxLat, point[1])
    })
    return { minLon, maxLon, minLat, maxLat }
  }

  makePath(geometry, project) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates
    const d = polygons.map(polygon =>
      polygon.map(ring =>
        ring.map((point, index) => {
          const projected = project(point)
          return `${index === 0 ? "M" : "L"}${projected[0].toFixed(2)},${projected[1].toFixed(2)}`
        }).join(" ") + " Z"
      ).join(" ")
    ).join(" ")
    path.setAttribute("d", d)
    path.setAttribute("class", "department")
    return path
  }

  styleDepartment(path, code) {
    const trip = this.trips[code]
    path.classList.toggle("is-visited", Boolean(trip?.visited))
    path.dataset.code = code
    path.addEventListener("click", () => this.openDepartment(code))
  }

  async openDepartment(code) {
    const response = await fetch(`/trips/${code}`)
    if (!response.ok) return
    const trip = await response.json()
    this.currentCode = code
    this.codeTarget.value = code
    this.codeLabelTarget.textContent = `DÉPARTEMENT ${code}`
    this.dialogNameTarget.textContent = trip.name
    this.visitedOnTarget.value = trip.visited_on || ""
    this.descriptionTarget.value = trip.description || ""
    this.setPhotoPreview(trip.photo_url)
    this.dialogTarget.showModal()
  }

  close() { this.dialogTarget.close() }

  async save(event) {
    event.preventDefault()
    const formData = new FormData(this.formTarget)
    const response = await fetch(`/trips/${this.currentCode}`, {
      method: "PATCH",
      headers: { "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]').content },
      body: formData
    })
    if (!response.ok) return
    const trip = await response.json()
    this.trips[trip.code] = trip
    this.updateProgress()
    const path = this.mapTarget.querySelector(`[data-code="${trip.code}"]`)
    path?.classList.toggle("is-visited", trip.visited)
    this.dialogTarget.close()
  }

  previewPhoto(event) {
    const file = event.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => this.setPhotoPreview(reader.result)
    reader.readAsDataURL(file)
  }

  setPhotoPreview(url) {
    this.photoPreviewTarget.innerHTML = url
      ? `<img src="${url}" alt="Photo souvenir">`
      : `<div class="photo-placeholder"><svg viewBox="0 0 24 24"><path d="M4 17l4-4 3 3 4-5 5 6M4 5h16v14H4z"/></svg><span>Ajouter une photo souvenir</span></div>`
  }

  updateProgress() {
    const visited = Object.values(this.trips).filter(trip => trip.visited).length
    this.visitedCountTarget.textContent = visited
    this.progressTarget.style.width = `${visited / 101 * 100}%`
  }

  handleWheel(event) {
    event.preventDefault()
    this.setZoom(this.zoomLevel + (event.deltaY < 0 ? 0.25 : -0.25))
  }

  zoomIn() {
    this.setZoom(this.zoomLevel + 0.25)
  }

  zoomOut() {
    this.setZoom(this.zoomLevel - 0.25)
  }

  resetZoom() {
    this.zoomLevel = 1
    this.pan = { x: 0, y: 0 }
    this.mapTarget.setAttribute("viewBox", "0 0 760 650")
  }

  setZoom(level) {
    this.zoomLevel = Math.min(3, Math.max(1, level))
    const width = this.baseViewBox.width / this.zoomLevel
    const height = this.baseViewBox.height / this.zoomLevel
    if (this.zoomLevel === 1) this.pan = { x: 0, y: 0 }
    this.applyViewBox(width, height)
  }

  applyViewBox(width = this.baseViewBox.width / this.zoomLevel, height = this.baseViewBox.height / this.zoomLevel) {
    const maxX = (this.baseViewBox.width - width) / 2
    const maxY = (this.baseViewBox.height - height) / 2
    this.pan.x = Math.min(maxX, Math.max(-maxX, this.pan.x))
    this.pan.y = Math.min(maxY, Math.max(-maxY, this.pan.y))

    const x = maxX + this.pan.x
    const y = maxY + this.pan.y
    this.mapTarget.setAttribute("viewBox", `${x} ${y} ${width} ${height}`)
  }

  startDrag(event) {
    if (this.zoomLevel <= 1) return
    this.dragging = true
    this.dragStart = { x: event.clientX, y: event.clientY }
    this.mapTarget.setPointerCapture(event.pointerId)
    this.mapTarget.classList.add("is-dragging")
  }

  dragMap(event) {
    if (!this.dragging) return

    const bounds = this.mapTarget.getBoundingClientRect()
    const width = this.baseViewBox.width / this.zoomLevel
    const height = this.baseViewBox.height / this.zoomLevel
    const dx = (event.clientX - this.dragStart.x) * (width / bounds.width)
    const dy = (event.clientY - this.dragStart.y) * (height / bounds.height)

    this.pan.x -= dx
    this.pan.y -= dy
    this.dragStart = { x: event.clientX, y: event.clientY }
    this.applyViewBox(width, height)
  }

  endDrag(event) {
    if (!this.dragging) return
    this.dragging = false
    this.mapTarget.classList.remove("is-dragging")
    if (this.mapTarget.hasPointerCapture?.(event.pointerId)) {
      this.mapTarget.releasePointerCapture(event.pointerId)
    }
  }

  spin() {
    const unvisited = Object.values(this.trips).filter(trip => !trip.visited)
    if (unvisited.length === 0) {
      this.rouletteNameTarget.textContent = "Tous les départements !"
      return
    }
    this.rouletteTarget.classList.add("is-spinning")
    let index = 0
    const interval = setInterval(() => {
      const preview = unvisited[index % unvisited.length]
      this.rouletteCodeTarget.textContent = preview.code
      this.rouletteNameTarget.textContent = preview.name
      index++
    }, 90)
    setTimeout(() => {
      clearInterval(interval)
      this.rouletteTarget.classList.remove("is-spinning")
      const selected = unvisited[Math.floor(Math.random() * unvisited.length)]
      this.rouletteCodeTarget.textContent = selected.code
      this.rouletteNameTarget.textContent = selected.name
      const path = this.mapTarget.querySelector(`[data-code="${selected.code}"]`)
      path?.classList.add("is-selected")
      setTimeout(() => path?.classList.remove("is-selected"), 10000)
    }, 1700)
  }
}
