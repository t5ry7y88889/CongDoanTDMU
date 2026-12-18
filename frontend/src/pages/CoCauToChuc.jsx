import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

const CoCauToChuc = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState(tabParam || 'ban-thuong-vu');
  const [selectedCadre, setSelectedCadre] = useState(null);
  const [units, setUnits] = useState([]);
  const [bchMembers, setBchMembers] = useState([]);
  const [btvMembers, setBtvMembers] = useState([]);
  const [ubktMembers, setUbktMembers] = useState([]);
  const [externalLinks, setExternalLinks] = useState([]);

  useEffect(() => {
    if (!tabParam) return;
    const t = setTimeout(() => setActiveTab(tabParam), 0);
    return () => clearTimeout(t);
  }, [tabParam]);

  useEffect(() => {
    if (!selectedCadre) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedCadre(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCadre]);

  useEffect(() => {
    let isMounted = true;
    fetch('/api/org-full-tree')
      .then((r) => r.json())
      .then((res) => {
        if (!isMounted) return;
        if (res && res.success && res.data) {
          const { cadres = [], units: rawUnits = [] } = res.data;

          if (Array.isArray(cadres) && cadres.length > 0) {
            const mappedCadres = cadres.map((c) => {
              const roleName = c.role || c.ChucVuCongDoan || 'Ủy viên';
              let tag = 'tag-executive';
              let tagText = roleName;
              if (roleName.includes('Chủ tịch') && !roleName.includes('Phó')) {
                tag = 'tag-president';
                tagText = 'Chủ tịch';
              } else if (roleName.includes('Phó Chủ tịch')) {
                tag = 'tag-vice-president';
                tagText = 'Phó Chủ tịch';
              } else if (roleName.includes('UBKT') || roleName.includes('Chủ nhiệm')) {
                tag = 'tag-vice-president';
              }

              return {
                id: c.id || c.MaNhanSu,
                name: c.name || c.HoVaTen || c.HoTen || 'Cán bộ Công đoàn',
                photo: c.photo || c.AvatarUrl || c.HinhAnh || '/images/default-avatar.svg',
                title: roleName,
                degree: c.degree || c.HocHamHocVi || c.HocVi || 'Cử nhân',
                unit: c.unit_name || c.unit || c.ChucVuChuyenMon || c.ChucVuChinhQuyen || 'Công đoàn Trường ĐH Thủ Dầu Một',
                email: c.email || c.Email || 'congdoan@tdmu.edu.vn',
                phone: c.phone || c.SoDienThoai || '',
                duties: c.duties || c.NhiemVuPhanCong || 'Tham gia công tác phong trào và thực hiện các nhiệm vụ do Ban Thường vụ phân công.',
                board_id: c.board_id || c.MaToChuc,
                tag,
                tagText
              };
            });

            setBchMembers(mappedCadres);

            const btv = mappedCadres.filter(
              (c) => c.board_id === 1 || (c.title && (c.title.includes('Chủ tịch') || c.title.includes('Thường vụ')))
            );
            setBtvMembers(btv.length > 0 ? btv : mappedCadres.slice(0, 3));

            const ubkt = mappedCadres.filter(
              (c) => c.board_id === 3 || (c.title && (c.title.includes('UBKT') || c.title.includes('Kiểm tra')))
            );
            setUbktMembers(ubkt.length > 0 ? ubkt : mappedCadres.slice(1, 4));
          }

          if (Array.isArray(rawUnits) && rawUnits.length > 0) {
            setUnits(rawUnits);
          }
        }
      })
      .catch(() => {});

    fetch('/api/external-links')
      .then((r) => r.json())
      .then((res) => {
        if (isMounted && res.success && Array.isArray(res.data)) {
          setExternalLinks(res.data);
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, []);

  const renderCadreRow = (c) => (
    <button
      key={c.id}
      type="button"
      className="cadre-card-item w-100 text-start bg-white"
      onClick={() => setSelectedCadre(c)}
    >
      <div className="d-flex align-items-center gap-3 min-w-0">
        <img
          src={c.photo}
          className="cadre-real-avatar"
          alt={c.name}
          width="56"
          height="56"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = '/images/default-avatar.svg';
          }}
        />
        <div className="min-w-0">
          <h3 className="fw-bold mb-1" style={{ fontSize: '15.5px', color: '#002855' }}>
            {c.name}
          </h3>
          <div className="small d-flex flex-wrap gap-3" style={{ color: '#475569' }}>
            <span>
              <i className="fa-solid fa-briefcase me-1" aria-hidden="true" />
              {c.unit}
            </span>
            <span>
              <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
              {c.email}
            </span>
          </div>
        </div>
      </div>
      <div className="text-end flex-shrink-0">
        <span className={`cadre-role-tag ${c.tag}`}>{c.tagText}</span>
        <div style={{ fontSize: '11.5px', marginTop: '4px', color: '#002855', fontWeight: 600 }}>
          Xem phân công &rsaquo;
        </div>
      </div>
    </button>
  );

  return (
    <div className="container my-3">
      <div className="breadcrumb-box mb-3">
        <Link to="/">Trang chủ</Link> / <span>Cơ cấu tổ chức Công đoàn</span>
      </div>

      <div className="row g-4">
        <div className="col-lg-9">
          <div className="content-box mb-4">
            <h1 className="tieudelon mb-3">CƠ CẤU TỔ CHỨC CÔNG ĐOÀN TRƯỜNG ĐẠI HỌC THỦ DẦU MỘT</h1>

            <div className="doc-filter-bar mb-4 d-flex flex-wrap gap-2" role="tablist" aria-label="Các ban và tổ công đoàn">
              {[
                { id: 'ban-thuong-vu', label: `Ban Thường vụ (${btvMembers.length})` },
                { id: 'ban-chap-hanh', label: `Ban Chấp hành (${bchMembers.length})` },
                { id: 'uy-ban-kiem-tra', label: `Ủy ban Kiểm tra (${ubktMembers.length})` },
                { id: '16-to-cong-doan', label: `Tổ Công đoàn cơ sở (${units.length})` }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.id}
                  className={`doc-tab-btn ${activeTab === t.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'ban-thuong-vu' && (
              <div>
                <h2 className="fw-bold mb-2" style={{ fontSize: '16px', color: '#002855' }}>
                  Ban Thường vụ Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
                </h2>
                <p className="small mb-3" style={{ color: '#475569' }}>
                  Ban Thường vụ trực tiếp điều hành các hoạt động giữa hai kỳ họp Ban Chấp hành và chỉ đạo hoạt động của các Tổ Công đoàn bộ phận.
                </p>
                {btvMembers.map(renderCadreRow)}
              </div>
            )}

            {activeTab === 'ban-chap-hanh' && (
              <div>
                <h2 className="fw-bold mb-2" style={{ fontSize: '16px', color: '#002855' }}>
                  Ban Chấp hành Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
                </h2>
                <p className="small mb-3" style={{ color: '#475569' }}>
                  Các ủy viên đại diện cho các khoa, viện và phòng chức năng, phụ trách các ban chuyên đề chăm lo quyền lợi đoàn viên.
                </p>
                {bchMembers.map(renderCadreRow)}
              </div>
            )}

            {activeTab === 'uy-ban-kiem-tra' && (
              <div>
                <h2 className="fw-bold mb-2" style={{ fontSize: '16px', color: '#002855' }}>
                  Ủy ban Kiểm tra Công đoàn khóa X (Nhiệm kỳ 2023 - 2028)
                </h2>
                <p className="small mb-3" style={{ color: '#475569' }}>
                  Giám sát thu chi tài chính công đoàn, giải quyết kiến nghị và kiểm tra việc chấp hành Điều lệ Công đoàn Việt Nam.
                </p>
                {ubktMembers.map(renderCadreRow)}
              </div>
            )}

            {activeTab === '16-to-cong-doan' && (
              <div>
                <h2 className="fw-bold mb-2" style={{ fontSize: '16px', color: '#002855' }}>
                  Mạng lưới các Tổ Công đoàn cơ sở trực thuộc
                </h2>
                <p className="small mb-3" style={{ color: '#475569' }}>
                  Danh sách Tổ Công đoàn tại các Khoa, Viện, Trung tâm và Phòng ban chức năng trong toàn trường:
                </p>

                <div className="table-responsive">
                  <table className="table table-hover table-bordered align-middle mb-0">
                    <thead className="table-light">
                      <tr style={{ fontSize: '13px' }}>
                        <th style={{ width: '84px' }} className="text-center">Mã Tổ</th>
                        <th>Tên Tổ Công đoàn cơ sở</th>
                        <th style={{ width: '210px' }}>Tổ trưởng / Đại diện</th>
                        <th style={{ width: '210px' }}>Email liên hệ</th>
                      </tr>
                    </thead>
                    <tbody style={{ fontSize: '13px' }}>
                      {units.map((u, i) => (
                        <tr key={u.id || i}>
                          <td className="text-center fw-bold" style={{ color: '#002855' }}>
                            {u.code || u.MaDinhDanh || `TCD${String(i + 1).padStart(2, '0')}`}
                          </td>
                          <td><strong>{u.name || u.TenToCongDoan}</strong></td>
                          <td>{u.leader || u.ToTruong || 'Ban Chấp hành Tổ'}</td>
                          <td style={{ color: '#475569' }}>
                            <i className="fa-regular fa-envelope me-1" aria-hidden="true" />
                            {u.email || u.EmailLienHe || 'congdoan@tdmu.edu.vn'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        <aside className="col-lg-3" aria-label="Thông tin tổ chức">
          <div className="panel-tdmu mb-4">
            <h2 className="panel-heading-tdmu m-0">Cơ cấu nhân sự</h2>
            <div className="p-3" style={{ fontSize: '13px', color: '#334155' }}>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Ban Thường vụ</span>
                <strong>{btvMembers.length} đồng chí</strong>
              </div>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Ban Chấp hành</span>
                <strong>{bchMembers.length} đồng chí</strong>
              </div>
              <div className="d-flex justify-content-between py-1 border-bottom">
                <span>Tổ Công đoàn bộ phận</span>
                <strong>{units.length} đơn vị</strong>
              </div>
              <div className="d-flex justify-content-between py-1">
                <span>Nhiệm kỳ hoạt động</span>
                <strong>2023 - 2028</strong>
              </div>
            </div>
          </div>

          <div className="panel-tdmu">
            <h2 className="panel-heading-tdmu m-0">Liên kết đơn vị</h2>
            <div className="list-group-tdmu">
              {externalLinks.length > 0 ? (
                externalLinks.map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="list-group-item">
                    {l.title}
                  </a>
                ))
              ) : (
                <>
                  <a href="https://tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Trường Đại học Thủ Dầu Một
                  </a>
                  <a href="https://danguy.tdmu.edu.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    Đảng bộ ĐH Thủ Dầu Một
                  </a>
                  <a href="https://binhduong.congdoan.vn/" target="_blank" rel="noopener noreferrer" className="list-group-item">
                    LĐLĐ Tỉnh Bình Dương
                  </a>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {selectedCadre && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cadreModalTitle"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1055,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <button
            type="button"
            aria-label="Đóng hồ sơ cán bộ"
            onClick={() => setSelectedCadre(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.55)',
              border: 'none',
              padding: 0
            }}
          />
          <div
            className="bg-white position-relative w-100"
            style={{
              zIndex: 1,
              maxWidth: '500px',
              borderRadius: '10px',
              overflow: 'hidden',
              border: '1px solid #E2E8F0',
              boxShadow: '0 20px 44px rgba(15, 23, 42, 0.24)'
            }}
          >
            <div className="profile-modal-header d-flex justify-content-between align-items-center">
              <h2 id="cadreModalTitle" className="fw-bold mb-0 text-white" style={{ fontSize: '15px' }}>
                Hồ sơ cán bộ Công đoàn TDMU
              </h2>
              <button
                type="button"
                className="btn-close btn-close-white"
                aria-label="Đóng"
                onClick={() => setSelectedCadre(null)}
              />
            </div>
            <div className="p-4" style={{ background: '#F8FAFC' }}>
              <div className="text-center mb-3">
                <img
                  src={selectedCadre.photo}
                  className="profile-large-img"
                  alt={selectedCadre.name}
                  width="88"
                  height="88"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = '/images/default-avatar.svg';
                  }}
                />
                <h3 className="fw-bold mt-3 mb-1" style={{ color: '#002855', fontSize: '17px' }}>
                  {selectedCadre.name}
                </h3>
                <span className={`cadre-role-tag ${selectedCadre.tag}`}>{selectedCadre.title}</span>
              </div>

              <div className="bg-white p-3 rounded border">
                <div className="profile-info-row">
                  <span className="profile-info-label">Học hàm / Học vị</span>
                  <span className="profile-info-val">{selectedCadre.degree}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Đơn vị công tác</span>
                  <span className="profile-info-val">{selectedCadre.unit}</span>
                </div>
                <div className="profile-info-row">
                  <span className="profile-info-label">Email công vụ</span>
                  <span className="profile-info-val fw-bold" style={{ color: '#002855' }}>{selectedCadre.email}</span>
                </div>
                <div className="profile-info-row border-bottom-0">
                  <span className="profile-info-label">Phân công nhiệm vụ</span>
                  <span className="profile-info-val" style={{ color: '#475569' }}>{selectedCadre.duties}</span>
                </div>
              </div>
            </div>
            <div className="px-4 py-2 bg-white border-top text-end">
              <button type="button" className="btn btn-sm btn-light border fw-semibold" onClick={() => setSelectedCadre(null)}>
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoCauToChuc;
