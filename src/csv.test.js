import test from 'node:test'
import assert from 'node:assert/strict'
import { csvText, parseCSV } from './portal/csv.js'

test('CSV hỗ trợ dấu phẩy, ngoặc kép, xuống dòng; từ chối hỏng và chống formula injection khi xuất', () => {
  const values = parseCSV('\uFEFFid,name\r\nSV01,"An, Bình"\r\nSV02,"Tên ""mẫu""\nHai dòng"')
  assert.equal(values[0].name, 'An, Bình')
  assert.equal(values[1].name, 'Tên "mẫu"\nHai dòng')
  assert.throws(() => parseCSV('id,name\nSV01,"thiếu'), /ngoặc/)
  assert.throws(() => parseCSV('id,id\n1,2'), /trùng/)
  assert.match(csvText(['name'], [['=SUM(1,2)']]), /'=SUM/)
})
