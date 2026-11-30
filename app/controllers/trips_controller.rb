class TripsController < ApplicationController
  def index
    @trips = Trip.order(:code)
  end

  def show
    trip = Trip.find_by!(code: params[:code])

    render json: trip_json(trip)
  end

  def update
    trip = Trip.find_by!(code: params[:code])
    trip.update!(trip_params.merge(visited: trip_params[:visited_on].present?))

    render json: trip_json(trip)
  rescue ActiveRecord::RecordInvalid => error
    render json: { errors: error.record.errors.full_messages }, status: :unprocessable_entity
  end

  private

  def trip_params
    params.require(:trip).permit(:visited_on, :description, :photo)
  end

  def trip_json(trip)
    {
      code: trip.code,
      name: trip.name,
      visited: trip.visited?,
      description: trip.description,
      visited_on: trip.visited_on,
      photo_url: trip.photo.attached? ? url_for(trip.photo) : nil
    }
  end
end
