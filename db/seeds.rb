require "json"

geojson = JSON.parse(File.read(Rails.root.join("app/assets/images/departements.geojson")))

geojson.fetch("features").each do |feature|
  properties = feature.fetch("properties")
  Trip.find_or_create_by!(code: properties.fetch("code")) do |trip|
    trip.name = properties.fetch("nom")
  end
end
