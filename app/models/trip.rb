class Trip < ApplicationRecord
  has_one_attached :photo

  validates :code, presence: true, uniqueness: true
  validates :name, presence: true
end
