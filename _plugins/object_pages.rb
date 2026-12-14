# frozen_string_literal: true

module NourLamps
  class ObjectPages < Jekyll::Generator
    def generate(site)
      ids = {}
      images_by_object = site.data.fetch("object_images", []).group_by { |image| image["Object ID"].to_s.strip }

      site.data.fetch("objects", []).each.with_index(2) do |record, row|
        number = record["Number"].to_s.strip
        id = record["Object ID"].to_s.strip
        id = Jekyll::Utils.slugify(number, mode: "ascii") if id.empty?

        unless id.match?(/\A[a-z0-9]+(?:-[a-z0-9]+)*\z/)
          raise Jekyll::Errors::FatalException,
                "objects.csv row #{row}: supply a lowercase Object ID using letters, digits, and hyphens"
        end

        if ids.key?(id)
          raise Jekyll::Errors::FatalException,
                "objects.csv row #{row}: Object ID #{id.inspect} is already used on row #{ids[id]}"
        end
        ids[id] = row

        images = images_by_object.fetch(id, [])
        primary_image = images.find { |image| image["Primary"] == "true" } || images.first
        page = Jekyll::PageWithoutAFile.new(site, site.source, "objects", "#{id}.html")
        page.data["layout"] = "object"
        page.data["title"] = number.empty? ? "Unnumbered object" : number
        page.data["object_record"] = record
        page.data["object_images"] = images
        page.data["primary_image"] = primary_image
        site.pages << page
      end
    end
  end
end
