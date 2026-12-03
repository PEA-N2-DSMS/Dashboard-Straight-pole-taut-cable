"""Keep the administrative boundaries for the eight patrol provinces."""
import json
from pathlib import Path
import sys

from shapely import make_valid
from shapely.geometry import Point, mapping, shape

# Provincial capitals are interior reference points in longitude, latitude order.
PROVINCES = {
    'พิษณุโลก': (100.261, 16.821),
    'น่าน': (100.771, 18.775),
    'แพร่': (100.140, 18.144),
    'อุตรดิตถ์': (100.100, 17.626),
    'สุโขทัย': (99.824, 17.006),
    'พิจิตร': (100.349, 16.441),
    'ตาก': (99.127, 16.883),
    'กำแพงเพชร': (99.523, 16.483),
}


def merge_nan_service_area(nan_districts):
    # Reference points within Mueang Nan and Phu Phiang, respectively.
    points = [Point(100.726, 18.788), Point(100.830, 18.737)]
    matches = [
        [(index, area) for index, area in nan_districts if area.covers(point)]
        for point in points
    ]
    if any(len(match) != 1 for match in matches):
        raise ValueError('Expected one district for each Nan service area reference point')
    (mueang_index, mueang), (phu_phiang_index, phu_phiang) = [match[0] for match in matches]
    if mueang_index == phu_phiang_index or mueang.boundary.intersection(phu_phiang.boundary).length == 0:
        raise ValueError('Mueang Nan and Phu Phiang must be distinct, adjacent districts')
    combined = mueang.union(phu_phiang)
    return {mueang_index, phu_phiang_index}, {
        'type': 'Feature',
        'properties': {'name': 'เขต กฟฟ. น่าน', 'serviceArea': True},
        'geometry': mapping(combined),
    }


def filter_boundaries(directory):
    province_path = directory / 'thailand-provinces.geojson'
    district_path = directory / 'thailand-districts.geojson'
    province_data = json.loads(province_path.read_text(encoding='utf-8'))
    district_data = json.loads(district_path.read_text(encoding='utf-8'))
    all_provinces = [
        (feature, make_valid(shape(feature['geometry'])))
        for feature in province_data['features']
    ]
    selected = {}
    for name, coordinate in PROVINCES.items():
        matches = [
            (index, feature, area)
            for index, (feature, area) in enumerate(all_provinces)
            if area.covers(Point(coordinate))
        ]
        if len(matches) != 1:
            raise ValueError(f'{name}: expected one matching province, found {len(matches)}')
        index, feature, area = matches[0]
        if index in selected:
            raise ValueError(f'{name}: multiple capitals matched one province')
        selected[index] = (name, feature, area)

    districts = []
    nan_districts = []
    counts = dict.fromkeys(PROVINCES, 0)
    for feature in district_data['features']:
        district_area = make_valid(shape(feature['geometry']))
        location = district_area.representative_point()
        for name, _, area in selected.values():
            if area.covers(location):
                counts[name] += 1
                if name == 'น่าน':
                    nan_districts.append((len(districts), district_area))
                districts.append(feature)
                break

    if not all(counts.values()):
        raise ValueError(f'Missing district coverage: {counts}')
    print('Districts by province:', counts)
    merged_indices, service_area = merge_nan_service_area(nan_districts)
    districts = [feature for index, feature in enumerate(districts) if index not in merged_indices]
    districts.append(service_area)
    print('Mueang Nan and Phu Phiang combined into one service area')
    for path, data, features in (
        (province_path, province_data, [feature for _, feature, _ in selected.values()]),
        (district_path, district_data, districts),
    ):
        data['features'] = features
        data.pop('bbox', None)
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    filter_boundaries(Path(sys.argv[1]))
