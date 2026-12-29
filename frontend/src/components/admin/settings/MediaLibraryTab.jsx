import React from 'react';
import QuanLyThuVienMedia from '../QuanLyThuVienMedia';
import QuanLyKhoTriThucAI from '../QuanLyKhoTriThucAI';

export default function MediaLibraryTab({ section }) {
  return section === 'knowledge' ? <QuanLyKhoTriThucAI /> : <QuanLyThuVienMedia />;
}
