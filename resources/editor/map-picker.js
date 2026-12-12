(function (root) {
    'use strict'

    const loadedAssets = new Set()

    const LEAFLET_CSS_SOURCES = [
        {
            url: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
            integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='
        },
        {
            url: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
            integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='
        }
    ]

    const LEAFLET_JS_SOURCES = [
        {
            url: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
            integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='
        },
        {
            url: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
            integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='
        }
    ]

    let mapInstance = null
    let markerInstance = null
    let selectedLocation = null
    let targetInput = null
    let $dialogEl = null
    let dialogOptions = {}
    let searchRequest = null
    let solarPreviewRequest = null
    let solarPreviewTimer = null
    let openInvalidateTimer = null

    function t (key) {
        if (typeof dialogOptions.translate === 'function') {
            return dialogOptions.translate(key)
        }
        return key
    }

    function loadAssetWithFallback (sources, type, onSuccess, onError, index = 0) {
        if (sources.some(src => loadedAssets.has(src.url))) {
            if (onSuccess) onSuccess()
            return
        }
        if (index >= sources.length) {
            if (onError) onError()
            return
        }

        const src = sources[index]
        let el
        if (type === 'js') {
            el = document.createElement('script')
            el.type = 'text/javascript'
            el.src = src.url
        } else if (type === 'css') {
            el = document.createElement('link')
            el.rel = 'stylesheet'
            el.type = 'text/css'
            el.href = src.url
        }

        if (!el) {
            if (onError) onError()
            return
        }

        if (src.integrity) {
            el.integrity = src.integrity
            el.crossOrigin = ''
        }

        el.onload = function () {
            loadedAssets.add(src.url)
            if (onSuccess) onSuccess()
        }
        el.onerror = function () {
            if (el.parentNode) {
                el.parentNode.removeChild(el)
            }
            loadAssetWithFallback(sources, type, onSuccess, onError, index + 1)
        }
        document.head.appendChild(el)
    }

    function getIdealDialogHeight () {
        const docHeight = $(document).height()
        return Math.min(800, docHeight < 600 ? docHeight - 30 : docHeight - 100)
    }

    function getTypedOrPlainValue ($input) {
        if (!$input || !$input.length) return ''
        if ($input.typedInput('instance')) {
            return $input.typedInput('value')
        }
        return $input.val()
    }

    function setTypedOrPlainValue ($input, value) {
        if (!$input || !$input.length) return
        if ($input.typedInput('instance')) {
            $input.typedInput('value', value)
            $input.trigger('focus')
            $input.typedInput('focus')
        } else {
            $input.val(value).trigger('focus')
        }
        $input.trigger('change')
    }

    function setOkEnabled (enabled) {
        if (!$dialogEl || !$dialogEl.length) return
        const $okBtn = $dialogEl.closest('.ui-dialog').find('.ui-scheduler-map-ok-btn')
        if (!$okBtn.length) return
        if ($okBtn.button('instance')) {
            $okBtn.button(enabled ? 'enable' : 'disable')
        } else {
            $okBtn.prop('disabled', !enabled)
                .toggleClass('ui-button-disabled ui-state-disabled', !enabled)
        }
    }

    function setStatus (message, isError = false) {
        if (!$dialogEl) return
        const $status = $dialogEl.find('#ui-scheduler-map-status')
        $status
            .text(message || '')
            .toggleClass('is-error', Boolean(isError))
            .toggle(Boolean(message))
    }

    function clearSolarPreview () {
        if (solarPreviewTimer) {
            clearTimeout(solarPreviewTimer)
            solarPreviewTimer = null
        }
        if (solarPreviewRequest) {
            solarPreviewRequest.abort()
            solarPreviewRequest = null
        }
        if ($dialogEl) {
            $dialogEl.find('#ui-scheduler-map-solar-preview').empty().hide()
        }
    }

    function fetchSolarPreview (lat, lng) {
        clearSolarPreview()
        const H = root.UISchedulerEditorHelpers
        if (!H || !$dialogEl) return

        const ctx = typeof dialogOptions.getContext === 'function' ? dialogOptions.getContext() : {}
        const nodeId = ctx && ctx.nodeId ? ctx.nodeId : '0'
        const timeZone = ctx && ctx.timeZone ? ctx.timeZone : ''
        const use24HourFormat = Boolean(ctx && ctx.use24HourFormat)
        const formattedCoords = H.formatLatLon(lat, lng, 5)

        solarPreviewTimer = setTimeout(function () {
            solarPreviewTimer = null
            const payload = {
                nodeId,
                expressionType: 'solar',
                solarType: 'selected',
                solarEvents: 'sunrise,sunset',
                defaultLocationType: 'fixed',
                defaultLocation: formattedCoords,
                offset: 0
            }
            if (timeZone) {
                payload.timeZone = timeZone
            }

            solarPreviewRequest = $.ajax({
                type: 'POST',
                url: 'ui-scheduler/' + encodeURIComponent(nodeId) + '/expressionTip',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                },
                dataType: 'json',
                data: JSON.stringify(payload)
            }).done(function (data) {
                if (!$dialogEl) return
                const times = H.extractSolarPreviewTimes(data)
                const sunriseText = H.formatSolarPreviewTime(times.sunrise, timeZone, use24HourFormat)
                const sunsetText = H.formatSolarPreviewTime(times.sunset, timeZone, use24HourFormat)
                if (!sunriseText && !sunsetText) return

                const $preview = $dialogEl.find('#ui-scheduler-map-solar-preview').empty()
                if (sunriseText) {
                    const $rise = $('<span/>', { class: 'ui-scheduler-solar-chip' })
                    $('<i/>', { class: 'fa fa-sun-o', 'aria-hidden': 'true' }).appendTo($rise)
                    $('<span/>').text(t('ui-scheduler.solarEvents.sunrise') + ': ' + sunriseText).appendTo($rise)
                    $preview.append($rise)
                }
                if (sunsetText) {
                    const $set = $('<span/>', { class: 'ui-scheduler-solar-chip' })
                    $('<i/>', { class: 'fa fa-moon-o', 'aria-hidden': 'true' }).appendTo($set)
                    $('<span/>').text(t('ui-scheduler.solarEvents.sunset') + ': ' + sunsetText).appendTo($set)
                    $preview.append($set)
                }
                $preview.show()
            }).always(function () {
                solarPreviewRequest = null
            })
        }, 300)
    }

    function createPinIcon () {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="38" viewBox="0 0 28 38">' +
            '<path class="ui-scheduler-map-pin-body" d="M14 1C6.82 1 1 6.82 1 14c0 9.6 13 23 13 23s13-13.4 13-23C27 6.82 21.18 1 14 1z"/>' +
            '<circle class="ui-scheduler-map-pin-core" cx="14" cy="14" r="5"/>' +
            '</svg>'
        return window.L.divIcon({
            className: 'ui-scheduler-map-pin-wrapper',
            html: svg,
            iconSize: [28, 38],
            iconAnchor: [14, 38]
        })
    }

    function setSelectedPoint (lat, lng, opts = {}) {
        const H = root.UISchedulerEditorHelpers
        if (!mapInstance || !window.L) return

        const normLat = H ? H.normalizeLatitude(lat) : lat
        const normLon = H ? H.normalizeLongitude(lng) : lng
        selectedLocation = { lat: normLat, lng: normLon }

        if (!markerInstance) {
            markerInstance = window.L.marker([normLat, normLon], {
                draggable: true,
                icon: createPinIcon()
            }).addTo(mapInstance)

            markerInstance.on('dragend', function (e) {
                const pos = e.target.getLatLng()
                setSelectedPoint(pos.lat, pos.lng)
            })
        } else {
            markerInstance.setLatLng([normLat, normLon])
        }

        if (opts.panTo) {
            const targetZoom = typeof opts.zoom === 'number' ? opts.zoom : mapInstance.getZoom()
            mapInstance.setView([normLat, normLon], targetZoom, { animate: true })
        }

        if ($dialogEl) {
            const formatted = H ? H.formatLatLon(normLat, normLon, 5) : (normLat + ' ' + normLon)
            $dialogEl.find('#ui-scheduler-map-coords-input')
                .val(formatted)
                .removeClass('input-error')
        }

        setStatus('', false)
        setOkEnabled(true)
        fetchSolarPreview(normLat, normLon)
    }

    function hideSearchResults () {
        if (!$dialogEl) return
        $dialogEl.find('#ui-scheduler-map-search-results').empty().hide()
    }

    function runPlaceSearch () {
        if (!$dialogEl) return
        const query = ($dialogEl.find('#ui-scheduler-map-search-input').val() || '').trim()
        if (!query) {
            hideSearchResults()
            return
        }

        if (searchRequest) {
            searchRequest.abort()
            searchRequest = null
        }

        const $results = $dialogEl.find('#ui-scheduler-map-search-results').empty().hide()
        setStatus(t('ui-scheduler.label.mapSearching'), false)

        searchRequest = $.ajax({
            type: 'GET',
            url: 'https://nominatim.openstreetmap.org/search',
            dataType: 'json',
            data: {
                format: 'json',
                limit: 5,
                q: query
            }
        }).done(function (items) {
            if (!$dialogEl) return
            if (!Array.isArray(items) || items.length === 0) {
                setStatus(t('ui-scheduler.label.mapNoResults'), false)
                hideSearchResults()
                return
            }

            setStatus('', false)
            items.forEach(function (item) {
                const lat = parseFloat(item.lat)
                const lon = parseFloat(item.lon)
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) return

                const $li = $('<li/>')
                const $btn = $('<button/>', { type: 'button', class: 'ui-scheduler-map-search-item' })
                    .text(item.display_name || (lat + ', ' + lon))
                $btn.on('click', function () {
                    hideSearchResults()
                    setSelectedPoint(lat, lon, { panTo: true, zoom: 12 })
                })
                $li.append($btn)
                $results.append($li)
            })

            if ($results.children().length > 0) {
                $results.show()
            } else {
                setStatus(t('ui-scheduler.label.mapNoResults'), false)
            }
        }).fail(function (jqXHR, textStatus) {
            if (textStatus === 'abort' || !$dialogEl) return
            hideSearchResults()
            setStatus(t('ui-scheduler.label.mapSearchError'), true)
        }).always(function () {
            searchRequest = null
        })
    }

    function handleLocateMe () {
        if (!$dialogEl) return
        if (!navigator.geolocation || !window.isSecureContext) {
            setStatus(t('ui-scheduler.label.mapLocateUnavailable'), true)
            return
        }

        const $locateBtn = $dialogEl.find('#ui-scheduler-map-locate-btn')
        const $icon = $locateBtn.find('i')
        $locateBtn.prop('disabled', true)
        $icon.removeClass('fa-crosshairs').addClass('fa-spinner fa-spin')
        setStatus(t('ui-scheduler.label.mapLocating'), false)

        navigator.geolocation.getCurrentPosition(
            function (pos) {
                if ($dialogEl) {
                    $locateBtn.prop('disabled', false)
                    $icon.removeClass('fa-spinner fa-spin').addClass('fa-crosshairs')
                }
                setSelectedPoint(pos.coords.latitude, pos.coords.longitude, { panTo: true, zoom: 12 })
            },
            function () {
                if ($dialogEl) {
                    $locateBtn.prop('disabled', false)
                    $icon.removeClass('fa-spinner fa-spin').addClass('fa-crosshairs')
                    setStatus(t('ui-scheduler.label.mapLocateDenied'), true)
                }
            },
            {
                enableHighAccuracy: false,
                timeout: 10000
            }
        )
    }

    function applyTypedCoords () {
        if (!$dialogEl) return
        const H = root.UISchedulerEditorHelpers
        const $coordsInput = $dialogEl.find('#ui-scheduler-map-coords-input')
        const raw = ($coordsInput.val() || '').trim()
        const parsed = H ? H.parseLatLon(raw) : null
        if (!parsed) {
            $coordsInput.addClass('input-error')
            setStatus(t('ui-scheduler.label.mapInvalidCoords'), true)
            return
        }
        $coordsInput.removeClass('input-error')
        const targetZoom = mapInstance ? Math.max(mapInstance.getZoom(), 11) : 11
        setSelectedPoint(parsed.lat, parsed.lon, { panTo: true, zoom: targetZoom })
    }

    function bindToolbarEvents () {
        if (!$dialogEl) return
        unbindToolbarEvents()

        $dialogEl.find('#ui-scheduler-map-search-btn').on('click.uiSchedulerMap', runPlaceSearch)
        $dialogEl.find('#ui-scheduler-map-search-input').on('keydown.uiSchedulerMap', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault()
                runPlaceSearch()
            } else if (e.key === 'Escape') {
                hideSearchResults()
            }
        })

        $dialogEl.find('#ui-scheduler-map-locate-btn').on('click.uiSchedulerMap', handleLocateMe)
        $dialogEl.find('#ui-scheduler-map-coords-apply').on('click.uiSchedulerMap', applyTypedCoords)
        $dialogEl.find('#ui-scheduler-map-coords-input').on('keydown.uiSchedulerMap', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault()
                applyTypedCoords()
            }
        }).on('input.uiSchedulerMap', function () {
            $(this).removeClass('input-error')
        })

        $(document).on('mousedown.uiSchedulerMap', function (e) {
            if ($dialogEl && !$(e.target).closest('.ui-scheduler-map-search-wrap').length) {
                hideSearchResults()
            }
        })
    }

    function unbindToolbarEvents () {
        $(document).off('.uiSchedulerMap')
        if ($dialogEl) {
            $dialogEl.find('#ui-scheduler-map-search-btn').off('.uiSchedulerMap')
            $dialogEl.find('#ui-scheduler-map-search-input').off('.uiSchedulerMap')
            $dialogEl.find('#ui-scheduler-map-locate-btn').off('.uiSchedulerMap')
            $dialogEl.find('#ui-scheduler-map-coords-apply').off('.uiSchedulerMap')
            $dialogEl.find('#ui-scheduler-map-coords-input').off('.uiSchedulerMap')
        }
    }

    function teardownMap () {
        if (openInvalidateTimer) {
            clearTimeout(openInvalidateTimer)
            openInvalidateTimer = null
        }
        if (searchRequest) {
            searchRequest.abort()
            searchRequest = null
        }
        clearSolarPreview()
        unbindToolbarEvents()
        hideSearchResults()

        if (markerInstance) {
            markerInstance.remove()
            markerInstance = null
        }
        if (mapInstance) {
            mapInstance.remove()
            mapInstance = null
        }
    }

    function showNotLoadedState () {
        if (!$dialogEl) return
        $dialogEl.find('.ui-scheduler-map-toolbar, .ui-scheduler-map-footer').hide()
        $dialogEl.find('.ui-scheduler-map-loading').hide()
        $dialogEl.find('.ui-scheduler-map-not-loaded').show()
        $dialogEl.find('#ui-scheduler-map').hide()
        setOkEnabled(false)
    }

    function showLoadingState () {
        if (!$dialogEl) return
        $dialogEl.find('.ui-scheduler-map-toolbar, .ui-scheduler-map-footer').hide()
        $dialogEl.find('.ui-scheduler-map-not-loaded').hide()
        $dialogEl.find('.ui-scheduler-map-loading').show()
        $dialogEl.find('#ui-scheduler-map').hide()
        setOkEnabled(false)
    }

    function createMap ($srcInput) {
        if (!$dialogEl) return
        const H = root.UISchedulerEditorHelpers
        $dialogEl.find('.ui-scheduler-map-loading').hide()

        if (!window.L || navigator.onLine === false) {
            showNotLoadedState()
            return
        }

        $dialogEl.find('.ui-scheduler-map-not-loaded').hide()
        $dialogEl.find('.ui-scheduler-map-toolbar, .ui-scheduler-map-footer').css('display', 'flex')
        $dialogEl.find('#ui-scheduler-map').show()

        const geoSupported = Boolean(navigator.geolocation && window.isSecureContext)
        const $locateBtn = $dialogEl.find('#ui-scheduler-map-locate-btn')
        $locateBtn.prop('disabled', !geoSupported)
        $locateBtn.attr('title', geoSupported
            ? t('ui-scheduler.label.mapLocateButton')
            : t('ui-scheduler.label.mapLocateUnavailable'))

        targetInput = $srcInput
        const raw = getTypedOrPlainValue(targetInput)
        const parsed = H ? H.parseLatLon(raw) : null
        const hasCoords = Boolean(parsed)

        teardownMap()
        bindToolbarEvents()

        const centerLat = hasCoords ? parsed.lat : 30.0
        const centerLon = hasCoords ? parsed.lon : 0.0
        const zoom = hasCoords ? 11 : 2

        mapInstance = window.L.map('ui-scheduler-map', {
            zoomControl: true,
            center: [centerLat, centerLon],
            zoom
        })

        window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(mapInstance)

        mapInstance.on('click', function (e) {
            hideSearchResults()
            setSelectedPoint(e.latlng.lat, e.latlng.lng)
        })

        if (hasCoords) {
            setSelectedPoint(parsed.lat, parsed.lon)
        } else {
            selectedLocation = null
            $dialogEl.find('#ui-scheduler-map-coords-input').val('').removeClass('input-error')
            clearSolarPreview()
            setStatus(t('ui-scheduler.label.mapClickPrompt'), false)
            setOkEnabled(false)
        }

        $dialogEl.dialog('option', 'position', { my: 'center', at: 'center', of: window })
        mapInstance.invalidateSize()
        openInvalidateTimer = setTimeout(function () {
            openInvalidateTimer = null
            if (mapInstance) {
                mapInstance.invalidateSize()
            }
        }, 180)
    }

    function initDialog (dialogSelector, options = {}) {
        destroy()
        dialogOptions = options || {}
        $dialogEl = $(dialogSelector)
        if (!$dialogEl.length) return

        $dialogEl.dialog({
            classes: {
                'ui-dialog-content': 'ui-scheduler-map-dialog-content'
            },
            autoOpen: false,
            height: getIdealDialogHeight(),
            width: '75%',
            minWidth: 320,
            maxWidth: 1000,
            modal: true,
            buttons: [
                {
                    text: t('ui-scheduler.label.mapCancel'),
                    click: function () {
                        $dialogEl.dialog('close')
                    }
                },
                {
                    text: t('ui-scheduler.label.mapOk'),
                    class: 'primary ui-scheduler-map-ok-btn',
                    click: function () {
                        const H = root.UISchedulerEditorHelpers
                        const chosen = selectedLocation
                        const $input = targetInput
                        $dialogEl.dialog('close')
                        if (chosen && $input) {
                            const formatted = H
                                ? H.formatLatLon(chosen.lat, chosen.lng, 5)
                                : (chosen.lat + ' ' + chosen.lng)
                            setTypedOrPlainValue($input, formatted)
                        }
                    }
                }
            ],
            show: {
                effect: 'fade',
                duration: 150
            },
            hide: {
                effect: 'fade',
                duration: 150
            },
            open: function () {
                $(this).css('padding', '0px')
                $dialogEl.dialog('option', 'height', getIdealDialogHeight())
                $dialogEl.dialog('option', 'position', { my: 'center', at: 'center', of: window })
                setOkEnabled(Boolean(selectedLocation))
            },
            resize: function () {
                if (mapInstance) {
                    mapInstance.invalidateSize()
                }
            },
            resizeStop: function () {
                if (mapInstance) {
                    mapInstance.invalidateSize()
                }
            },
            close: function () {
                teardownMap()
            }
        })
    }

    function open ($srcInput) {
        if (!$dialogEl || !$dialogEl.length) return
        selectedLocation = null
        $dialogEl.find('#ui-scheduler-map-search-input').val('')
        $dialogEl.dialog('open')

        if (navigator.onLine === false) {
            showNotLoadedState()
            return
        }

        showLoadingState()
        loadAssetWithFallback(LEAFLET_CSS_SOURCES, 'css', function () {
            loadAssetWithFallback(LEAFLET_JS_SOURCES, 'js', function () {
                createMap($srcInput)
            }, showNotLoadedState)
        }, showNotLoadedState)
    }

    function destroy () {
        teardownMap()
        targetInput = null
        selectedLocation = null
        dialogOptions = {}
        if ($dialogEl && $dialogEl.length) {
            if ($dialogEl.dialog('instance')) {
                $dialogEl.dialog('destroy')
            }
            $dialogEl.remove()
            $dialogEl = null
        }
    }

    root.UISchedulerMapPicker = {
        initDialog,
        open,
        destroy
    }
})(window)
