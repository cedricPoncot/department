class CreateTrips < ActiveRecord::Migration[8.1]
  def change
    create_table :trips do |t|
      t.string :code, null: false
      t.string :name, null: false
      t.text :description
      t.date :visited_on
      t.boolean :visited, null: false, default: false

      t.timestamps
    end

    add_index :trips, :code, unique: true
  end
end
